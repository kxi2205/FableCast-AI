import asyncio
import json
import re
import time
from dataclasses import dataclass
from typing import Optional

import httpx

from app.core.config import get_settings
from app.models.character import CharacterBot

_http_client: Optional[httpx.AsyncClient] = None
_http_client_loop_id: Optional[int] = None
_model_cooldowns: dict[str, float] = {}
_last_provider_errors: dict[str, str] = {}
_rr_counter: int = 0
_RATE_LIMIT_COOLDOWN_SECONDS = 12.0
_MISTRAL_429_COOLDOWN_SECONDS = 4.0
_AUTH_COOLDOWN_SECONDS = 300.0


def get_provider_diagnostics() -> dict[str, str]:
    return dict(_last_provider_errors)

_GROQ_FALLBACK_MODELS = [
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-20b",
]
_GEMINI_FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
]
_CEREBRAS_FALLBACK_MODELS = [
    "llama3.1-8b",
]
_OPENROUTER_FALLBACK_MODELS = [
    "google/gemma-3-27b-it:free",
    "mistralai/mistral-small-3.1-24b-instruct:free",
]
_MISTRAL_FALLBACK_MODELS = [
    "open-mistral-nemo",
    "ministral-8b-latest",
]
_SAMBANOVA_FALLBACK_MODELS = [
    "MiniMax-M3.1-Flash",
    "GLM-5.3",
    "gpt-oss-120b",
]
_GITHUB_FALLBACK_MODELS = [
    "meta/Llama-3.3-70B-Instruct",
    "mistral-ai/mistral-small-2503",
]


def _split_keys(raw: str) -> list[str]:
    return [k.strip() for k in (raw or "").split(",") if k.strip()]


def _dedupe_models(primary: str, fallbacks: list[str]) -> list[str]:
    out = [primary] if primary else []
    for m in fallbacks:
        if m and m not in out:
            out.append(m)
    return out
_REFUSAL_MARKERS = (
    "as an ai",
    "i cannot fulfill this request",
    "i can't fulfill this request",
    "i cannot engage in romantic",
    "i'm unable to engage in",
    "i cannot assist with",
    "i'm sorry, i can't",
    "i cannot generate content",
    "against my guidelines",
    "violates my safety",
)


def _looks_like_refusal(text: str) -> bool:
    low = text.strip().lower()
    if len(low) > 420:
        return False
    return any(marker in low for marker in _REFUSAL_MARKERS)


def _get_http_client() -> httpx.AsyncClient:
    global _http_client, _http_client_loop_id
    try:
        loop_id = id(asyncio.get_running_loop())
    except RuntimeError:
        loop_id = None
    if _http_client is None or _http_client.is_closed or _http_client_loop_id != loop_id:
        _http_client = httpx.AsyncClient(timeout=25.0)
        _http_client_loop_id = loop_id
    return _http_client


def _build_gemini_contents(history: list[dict[str, str]]) -> list[dict]:
    """Converts chat history to Gemini format, merging consecutive same-role turns."""
    contents: list[dict] = []
    for msg in history:
        text = (msg.get("content") or "").strip()
        if not text:
            continue
        role = "model" if msg.get("role") == "assistant" else "user"
        if contents and contents[-1]["role"] == role:
            contents[-1]["parts"][0]["text"] += "\n\n" + text
        else:
            contents.append({"role": role, "parts": [{"text": text}]})
    if not contents:
        contents.append({"role": "user", "parts": [{"text": "Continue the scene."}]})
    return contents


@dataclass
class OutputBlock:
    sender_type: str  # character | narrator
    message_type: str  # speech | narration | classic_rp
    speaker_name: str
    content: str


@dataclass
class GenerationResult:
    blocks: list[OutputBlock]
    provider_used: str


def _parse_structured_blocks(raw_text: str, char_name: str, narrative_mode: str) -> list[OutputBlock]:
    cleaned = raw_text.strip()

    if narrative_mode == "classic_rp":
        return [
            OutputBlock(
                sender_type="character",
                message_type="classic_rp",
                speaker_name=char_name,
                content=cleaned,
            )
        ]

    # Try extracting JSON array/object even if wrapped in ```json ... ``` or truncated
    fence_match = re.search(r"```(?:json)?\s*([\[{].*?)(?:```|$)", cleaned, flags=re.DOTALL)
    candidate = fence_match.group(1).strip() if fence_match else cleaned
    attempts = [candidate]
    start_arr = candidate.find("[")
    start_obj = candidate.find("{")
    if start_arr != -1:
        sub = candidate[start_arr:]
        attempts.append(sub)
        if not sub.rstrip().endswith("]"):
            attempts.append(sub.rstrip().rstrip(",") + "]")
    elif start_obj != -1:
        attempts.append(candidate[start_obj:])

    parsed_items: list[dict] = []
    for att in attempts:
        try:
            parsed = json.loads(att)
            if isinstance(parsed, dict):
                parsed_items = [parsed]
                break
            if isinstance(parsed, list):
                parsed_items = [x for x in parsed if isinstance(x, dict)]
                break
        except (json.JSONDecodeError, TypeError):
            continue

    if not parsed_items:
        for m in re.finditer(r"\{[^{}]*\"content\"\s*:\s*\"(?:\\.|[^\"\\])*\"[^{}]*\}", cleaned, flags=re.DOTALL):
            try:
                obj = json.loads(m.group(0))
                if isinstance(obj, dict):
                    parsed_items.append(obj)
            except (json.JSONDecodeError, TypeError):
                continue

    if parsed_items:
        blocks: list[OutputBlock] = []
        for item in parsed_items:
            btype = str(item.get("type", "speech")).lower().strip()
            content = str(item.get("content", "")).strip()
            if not content:
                continue
            if btype == "narration":
                clean_narration = re.sub(
                    r"^\s*\[?(?:Scene Action|Plot & Scene Action|Narration)\]?\s*:\s*",
                    "",
                    content,
                    flags=re.IGNORECASE,
                ).strip()
                if not clean_narration:
                    continue
                blocks.append(
                    OutputBlock(
                        sender_type="narrator",
                        message_type="narration",
                        speaker_name="Scene",
                        content=clean_narration,
                    )
                )
            else:
                blocks.append(
                    OutputBlock(
                        sender_type="character",
                        message_type="speech",
                        speaker_name=str(item.get("speaker") or char_name).strip(),
                        content=content.strip('"'),
                    )
                )
        if blocks:
            return blocks

    # Fallback heuristic: split *narration* segments and spoken text cleanly
    narration_parts = [m.strip() for m in re.findall(r"\*(.+?)\*", cleaned, flags=re.DOTALL) if m.strip()]
    speech_part = re.sub(r"\*.+?\*", "", cleaned, flags=re.DOTALL).strip().strip('"').strip()

    fallback_blocks: list[OutputBlock] = []
    if speech_part:
        fallback_blocks.append(
            OutputBlock(
                sender_type="character",
                message_type="speech",
                speaker_name=char_name,
                content=speech_part,
            )
        )
    if narration_parts:
        fallback_blocks.append(
            OutputBlock(
                sender_type="narrator",
                message_type="narration",
                speaker_name="Scene",
                content=" ".join(narration_parts),
            )
        )
    if not fallback_blocks:
        fallback_blocks.append(
            OutputBlock(
                sender_type="character",
                message_type="speech",
                speaker_name=char_name,
                content=cleaned or "...",
            )
        )
    return fallback_blocks


def _generate_demo_response(
    bot: CharacterBot,
    user_name: str,
    user_message: str,
    narrative_mode: str,
) -> list[OutputBlock]:
    trait_hint = (bot.personality_traits.split(",")[0].strip() if bot.personality_traits else "focused").lower()
    snippet = user_message.strip()
    if len(snippet) > 90:
        snippet = snippet[:87].rstrip() + "..."

    if "?" in user_message:
        speech = (
            f"You're asking the right question, {user_name}—though you might not like how blunt my answer is. "
            f"If we're going to deal with \"{snippet}\", then stop hedging and tell me what you're really prepared to risk."
        )
    else:
        speech = (
            f"Interesting move, {user_name}. Most people wouldn't say \"{snippet}\" straight to my face. "
            f"Let's see if you actually mean it."
        )

    if narrative_mode == "classic_rp":
        return [
            OutputBlock(
                sender_type="character",
                message_type="classic_rp",
                speaker_name=bot.name,
                content=(
                    f"*{bot.name} studies {user_name} with a distinctly {trait_hint} gaze, letting the silence stretch for a beat before answering.* "
                    f"\"{speech}\""
                ),
            )
        ]

    if narrative_mode == "user_led_plot":
        return [
            OutputBlock(
                sender_type="character",
                message_type="speech",
                speaker_name=bot.name,
                content=speech,
            ),
            OutputBlock(
                sender_type="narrator",
                message_type="narration",
                speaker_name="Scene",
                content=(
                    f"{bot.name} holds steady with a {trait_hint} expression, waiting to see how {user_name} directs the next beat."
                ),
            ),
        ]

    # Default: split_scene
    return [
        OutputBlock(
            sender_type="character",
            message_type="speech",
            speaker_name=bot.name,
            content=speech,
        ),
        OutputBlock(
            sender_type="narrator",
            message_type="narration",
            speaker_name="Scene",
            content=(
                f"{bot.name} shifts slightly, a {trait_hint} glint catching the light as the tension between them sharpens. "
                f"Around them, the quiet hum of the room gives way to the sense that whatever {user_name} decides next will set the real plot in motion."
            ),
        ),
    ]


async def _try_openai_compat(
    client: httpx.AsyncClient,
    provider_name: str,
    url: str,
    keys: list[str],
    models: list[str],
    system_prompt: str,
    history: list[dict[str, str]],
    max_tokens: int,
    temperature: float,
    extra_headers: Optional[dict[str, str]] = None,
    ignore_cooldown: bool = False,
) -> Optional[tuple[str, str]]:
    messages = [{"role": "system", "content": system_prompt}] + history
    now = time.monotonic()
    for key_idx, api_key in enumerate(keys):
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            **(extra_headers or {}),
        }
        for model_name in models:
            bucket = f"{provider_name}:{key_idx}:{model_name}"
            if not ignore_cooldown and now < _model_cooldowns.get(bucket, 0.0):
                continue
            try:
                payload: dict = {
                    "model": model_name,
                    "messages": messages,
                    "temperature": temperature,
                    "max_tokens": max(max_tokens, 1024) if "gpt-oss" in model_name else max_tokens,
                }
                if provider_name in ("groq", "openrouter"):
                    payload["frequency_penalty"] = 0.45
                    payload["presence_penalty"] = 0.35
                if "gpt-oss" in model_name:
                    payload["reasoning_effort"] = "low"
                resp = await client.post(url, headers=headers, json=payload, timeout=16.0)
                if resp.status_code == 429 and provider_name == "mistral":
                    # Mistral free tier is 1 req/sec — wait 1.1s and retry once before failing over
                    await asyncio.sleep(1.1)
                    resp = await client.post(url, headers=headers, json=payload, timeout=16.0)
                if resp.status_code == 429:
                    cd = (
                        _MISTRAL_429_COOLDOWN_SECONDS
                        if provider_name == "mistral"
                        else _RATE_LIMIT_COOLDOWN_SECONDS
                    )
                    _model_cooldowns[bucket] = time.monotonic() + cd
                    _last_provider_errors[f"{provider_name}:{model_name}"] = f"429: {resp.text[:100]}"
                    print(f"[LLM] {provider_name} 429 on {model_name}; cooling down {cd:.0f}s")
                    continue
                if resp.status_code in (400, 401, 403, 404, 422):
                    _model_cooldowns[bucket] = time.monotonic() + _AUTH_COOLDOWN_SECONDS
                    _last_provider_errors[f"{provider_name}:{model_name}"] = f"{resp.status_code}: {resp.text[:120]}"
                    print(f"[LLM] {provider_name} {resp.status_code} on {model_name}: {resp.text[:160]}")
                    continue
                resp.raise_for_status()
                data = resp.json()
                raw = str(data["choices"][0]["message"]["content"] or "").strip()
                if raw and not _looks_like_refusal(raw):
                    _last_provider_errors.pop(f"{provider_name}:{model_name}", None)
                    return raw, f"{provider_name}:{model_name}"
                if raw:
                    _last_provider_errors[f"{provider_name}:{model_name}"] = "refusal"
                    print(f"[LLM] {provider_name} refusal on {model_name}; failing over")
            except Exception as exc:
                _last_provider_errors[f"{provider_name}:{model_name}"] = f"{type(exc).__name__}: {str(exc)[:100]}"
                print(f"[LLM] {provider_name} error on {model_name}: {exc}")
                _model_cooldowns[bucket] = time.monotonic() + 15.0
                continue
    return None


async def generate_raw_text(
    system_prompt: str,
    history: list[dict[str, str]],
    provider_override: Optional[str] = None,
    max_tokens: int = 1200,
    temperature: float = 0.7,
    plan_tier: str = "free",
) -> tuple[Optional[str], str]:
    """Shared swappable LLM call with multi-provider, multi-model, multi-key failover."""
    settings = get_settings()
    configured = (provider_override or settings.llm_provider).lower().strip()
    gemini_model = settings.gemini_plus_model if plan_tier == "plus" else settings.gemini_model
    groq_model = settings.groq_plus_model if plan_tier == "plus" else settings.groq_model

    if configured == "auto":
        # Round-robin across fast primary providers so concurrent users don't hammer one rate-limit bucket
        global _rr_counter
        fast_pool = [
            p
            for p, k in (
                ("groq", settings.groq_api_key),
                ("mistral", settings.mistral_api_key),
                ("sambanova", settings.sambanova_api_key),
                ("github", settings.github_models_token),
                ("cerebras", settings.cerebras_api_key),
            )
            if k.strip()
        ]
        if len(fast_pool) > 1:
            shift = _rr_counter % len(fast_pool)
            _rr_counter += 1
            fast_pool = fast_pool[shift:] + fast_pool[:shift]
        order = fast_pool + [p for p in ("gemini", "openrouter") if p not in fast_pool]
    elif configured in ("groq", "cerebras", "gemini", "openrouter", "mistral", "sambanova", "github"):
        order = [configured]
    else:
        order = []

    client = _get_http_client()

    for provider in order:
        if provider == "groq":
            keys = _split_keys(settings.groq_api_key)
            if not keys:
                continue
            groq_models = _dedupe_models(groq_model, _GROQ_FALLBACK_MODELS)
            if len(groq_models) > 1:
                gshift = _rr_counter % len(groq_models)
                _rr_counter += 1
                groq_models = groq_models[gshift:] + groq_models[:gshift]
            hit = await _try_openai_compat(
                client=client,
                provider_name="groq",
                url="https://api.groq.com/openai/v1/chat/completions",
                keys=keys,
                models=groq_models,
                system_prompt=system_prompt,
                history=history,
                max_tokens=max_tokens,
                temperature=temperature,
            )
            if hit:
                return hit

        elif provider == "cerebras":
            keys = _split_keys(settings.cerebras_api_key)
            if not keys:
                continue
            hit = await _try_openai_compat(
                client=client,
                provider_name="cerebras",
                url="https://api.cerebras.ai/v1/chat/completions",
                keys=keys,
                models=_dedupe_models(settings.cerebras_model, _CEREBRAS_FALLBACK_MODELS),
                system_prompt=system_prompt,
                history=history,
                max_tokens=max_tokens,
                temperature=temperature,
            )
            if hit:
                return hit

        elif provider == "gemini":
            keys = _split_keys(settings.gemini_api_key)
            if not keys:
                continue
            contents = _build_gemini_contents(history)
            models = _dedupe_models(gemini_model, _GEMINI_FALLBACK_MODELS)
            now = time.monotonic()
            for key_idx, api_key in enumerate(keys):
                for model_name in models:
                    bucket = f"gemini:{key_idx}:{model_name}"
                    if now < _model_cooldowns.get(bucket, 0.0):
                        continue
                    try:
                        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
                        payload = {
                            "system_instruction": {"parts": [{"text": system_prompt}]},
                            "contents": contents,
                            "generationConfig": {
                                "temperature": temperature,
                                "maxOutputTokens": max_tokens,
                            },
                            "safetySettings": [
                                {"category": "HARM_CATEGORY_HARASSMENT", "threshold": "BLOCK_ONLY_HIGH"},
                                {"category": "HARM_CATEGORY_HATE_SPEECH", "threshold": "BLOCK_ONLY_HIGH"},
                                {"category": "HARM_CATEGORY_SEXUALLY_EXPLICIT", "threshold": "BLOCK_ONLY_HIGH"},
                                {"category": "HARM_CATEGORY_DANGEROUS_CONTENT", "threshold": "BLOCK_ONLY_HIGH"},
                            ],
                        }
                        resp = await client.post(
                            url,
                            headers={
                                "x-goog-api-key": api_key,
                                "Content-Type": "application/json",
                            },
                            json=payload,
                            timeout=16.0,
                        )
                        if resp.status_code == 429:
                            _model_cooldowns[bucket] = time.monotonic() + _RATE_LIMIT_COOLDOWN_SECONDS
                            _last_provider_errors[f"gemini:{model_name}"] = f"429: {resp.text[:100]}"
                            print(f"[LLM] gemini 429 on {model_name}; failing over")
                            continue
                        if resp.status_code in (400, 401, 403, 404):
                            _model_cooldowns[bucket] = time.monotonic() + _AUTH_COOLDOWN_SECONDS
                            _last_provider_errors[f"gemini:{model_name}"] = f"{resp.status_code}: {resp.text[:120]}"
                            print(f"[LLM] gemini {resp.status_code} on {model_name}; cooling down")
                            continue
                        resp.raise_for_status()
                        data = resp.json()
                        candidates = data.get("candidates") or []
                        first_content = (
                            candidates[0].get("content")
                            if candidates and isinstance(candidates[0], dict)
                            else None
                        )
                        parts = (
                            first_content.get("parts") or []
                            if isinstance(first_content, dict)
                            else []
                        )
                        raw = "".join(
                            str(p.get("text", "")) for p in parts if isinstance(p, dict)
                        ).strip()
                        if raw and not _looks_like_refusal(raw):
                            _last_provider_errors.pop(f"gemini:{model_name}", None)
                            return raw, f"gemini:{model_name}"
                        _last_provider_errors[f"gemini:{model_name}"] = "empty/filtered/refusal"
                        print(f"[LLM] gemini empty/filtered/refusal on {model_name}; failing over")
                    except Exception as exc:
                        _last_provider_errors[f"gemini:{model_name}"] = f"{type(exc).__name__}: {str(exc)[:100]}"
                        print(f"[LLM] gemini error on {model_name}: {exc}")
                        _model_cooldowns[bucket] = time.monotonic() + 15.0
                        continue

        elif provider == "openrouter":
            keys = _split_keys(settings.openrouter_api_key)
            if not keys:
                continue
            hit = await _try_openai_compat(
                client=client,
                provider_name="openrouter",
                url="https://openrouter.ai/api/v1/chat/completions",
                keys=keys,
                models=_dedupe_models(settings.openrouter_model, _OPENROUTER_FALLBACK_MODELS),
                system_prompt=system_prompt,
                history=history,
                max_tokens=max_tokens,
                temperature=temperature,
                extra_headers={
                    "HTTP-Referer": "https://fable-cast-ai.vercel.app",
                    "X-Title": "Fablecast AI",
                },
            )
            if hit:
                return hit

        elif provider == "mistral":
            keys = _split_keys(settings.mistral_api_key)
            if not keys:
                continue
            hit = await _try_openai_compat(
                client=client,
                provider_name="mistral",
                url="https://api.mistral.ai/v1/chat/completions",
                keys=keys,
                models=_dedupe_models(settings.mistral_model, _MISTRAL_FALLBACK_MODELS),
                system_prompt=system_prompt,
                history=history,
                max_tokens=max_tokens,
                temperature=temperature,
            )
            if hit:
                return hit

        elif provider == "sambanova":
            keys = _split_keys(settings.sambanova_api_key)
            if not keys:
                continue
            hit = await _try_openai_compat(
                client=client,
                provider_name="sambanova",
                url="https://api.sambanova.ai/v1/chat/completions",
                keys=keys,
                models=_dedupe_models(settings.sambanova_model, _SAMBANOVA_FALLBACK_MODELS),
                system_prompt=system_prompt,
                history=history,
                max_tokens=max_tokens,
                temperature=temperature,
            )
            if hit:
                return hit

        elif provider == "github":
            keys = _split_keys(settings.github_models_token)
            if not keys:
                continue
            hit = await _try_openai_compat(
                client=client,
                provider_name="github",
                url="https://models.github.ai/inference/chat/completions",
                keys=keys,
                models=_dedupe_models(settings.github_models_model, _GITHUB_FALLBACK_MODELS),
                system_prompt=system_prompt,
                history=history,
                max_tokens=max_tokens,
                temperature=temperature,
            )
            if hit:
                return hit

    # Last-chance retry if every model was skipped due to brief local 429 cooldown
    if order:
        await asyncio.sleep(1.5)
        for provider in order:
            if provider == "groq" and _split_keys(settings.groq_api_key):
                hit = await _try_openai_compat(
                    client=client,
                    provider_name="groq",
                    url="https://api.groq.com/openai/v1/chat/completions",
                    keys=_split_keys(settings.groq_api_key),
                    models=_dedupe_models(groq_model, _GROQ_FALLBACK_MODELS),
                    system_prompt=system_prompt,
                    history=history,
                    max_tokens=max_tokens,
                    temperature=temperature,
                    ignore_cooldown=True,
                )
                if hit:
                    return hit
            elif provider == "mistral" and _split_keys(settings.mistral_api_key):
                hit = await _try_openai_compat(
                    client=client,
                    provider_name="mistral",
                    url="https://api.mistral.ai/v1/chat/completions",
                    keys=_split_keys(settings.mistral_api_key),
                    models=_dedupe_models(settings.mistral_model, _MISTRAL_FALLBACK_MODELS),
                    system_prompt=system_prompt,
                    history=history,
                    max_tokens=max_tokens,
                    temperature=temperature,
                    ignore_cooldown=True,
                )
                if hit:
                    return hit

    return None, "demo"


async def generate_character_reply(
    bot: CharacterBot,
    user_name: str,
    user_message: str,
    system_prompt: str,
    history: list[dict[str, str]],
    narrative_mode: str,
    provider_override: Optional[str] = None,
    plan_tier: str = "free",
) -> GenerationResult:
    raw, provider_used = await generate_raw_text(
        system_prompt=system_prompt,
        history=history,
        provider_override=provider_override,
        max_tokens=650,
        temperature=0.85,
        plan_tier=plan_tier,
    )
    if raw:
        return GenerationResult(
            blocks=_parse_structured_blocks(raw, bot.name, narrative_mode),
            provider_used=provider_used,
        )

    return GenerationResult(
        blocks=_generate_demo_response(bot, user_name, user_message, narrative_mode),
        provider_used="demo",
    )
