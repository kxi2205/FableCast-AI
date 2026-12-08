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
_gemini_cooldown_until: float = 0.0
_GEMINI_429_COOLDOWN_SECONDS = 65.0
_GEMINI_AUTH_COOLDOWN_SECONDS = 600.0
_groq_model_cooldowns: dict[str, float] = {}
_GROQ_429_COOLDOWN_SECONDS = 65.0
_GROQ_FALLBACK_MODELS = [
    "openai/gpt-oss-20b",
    "qwen/qwen3.8-27b",
]
_REFUSAL_MARKERS = (
    "as an ai",
    "i cannot fulfill this request",
    "i can't fulfill this request",
    "i cannot engage in romantic",
    "i'm unable to engage in",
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

    # Try extracting JSON array even if wrapped in ```json ... ```
    json_candidate = cleaned
    fence_match = re.search(r"```(?:json)?\s*(\[.*?\])\s*```", cleaned, flags=re.DOTALL)
    if fence_match:
        json_candidate = fence_match.group(1)
    else:
        bracket_match = re.search(r"\[.*\]", cleaned, flags=re.DOTALL)
        if bracket_match:
            json_candidate = bracket_match.group(0)

    try:
        parsed = json.loads(json_candidate)
        if isinstance(parsed, list):
            blocks: list[OutputBlock] = []
            for item in parsed:
                if not isinstance(item, dict):
                    continue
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
    except (json.JSONDecodeError, TypeError):
        pass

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


async def generate_raw_text(
    system_prompt: str,
    history: list[dict[str, str]],
    provider_override: Optional[str] = None,
    max_tokens: int = 1200,
    temperature: float = 0.7,
    plan_tier: str = "free",
) -> tuple[Optional[str], str]:
    """Shared swappable LLM call with Gemini -> Groq failover and Free/Plus model routing."""
    settings = get_settings()
    configured = (provider_override or settings.llm_provider).lower().strip()
    gemini_model = settings.gemini_plus_model if plan_tier == "plus" else settings.gemini_model
    groq_model = settings.groq_plus_model if plan_tier == "plus" else settings.groq_model

    if configured == "auto":
        order = ["groq", "gemini"]
    elif configured in ("gemini", "groq"):
        order = [configured]
    else:
        order = []

    global _gemini_cooldown_until
    client = _get_http_client()

    for provider in order:
        if provider == "gemini" and settings.gemini_api_key.strip():
            if configured == "auto" and time.monotonic() < _gemini_cooldown_until:
                continue
            try:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{gemini_model}:generateContent"
                contents = _build_gemini_contents(history)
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
                        "x-goog-api-key": settings.gemini_api_key.strip(),
                        "Content-Type": "application/json",
                    },
                    json=payload,
                )
                if resp.status_code == 429:
                    _gemini_cooldown_until = time.monotonic() + _GEMINI_429_COOLDOWN_SECONDS
                    print(f"[LLM] Gemini 429 on {gemini_model}; failing over to Groq")
                    continue
                if resp.status_code in (401, 403, 404):
                    _gemini_cooldown_until = time.monotonic() + _GEMINI_AUTH_COOLDOWN_SECONDS
                    print(f"[LLM] Gemini {resp.status_code} on {gemini_model}; cooling down")
                    continue
                resp.raise_for_status()
                data = resp.json()
                candidates = data.get("candidates") or []
                first_content = candidates[0].get("content") if candidates and isinstance(candidates[0], dict) else None
                parts = first_content.get("parts") or [] if isinstance(first_content, dict) else []
                raw = "".join(str(p.get("text", "")) for p in parts if isinstance(p, dict)).strip()
                if raw and not _looks_like_refusal(raw):
                    return raw, f"gemini:{gemini_model}"
                print(f"[LLM] Gemini returned empty/filtered/refusal on {gemini_model}; failing over to Groq")
            except Exception as exc:
                print(f"[LLM] Gemini error on {gemini_model}: {exc}")
                _gemini_cooldown_until = time.monotonic() + _GEMINI_429_COOLDOWN_SECONDS
                continue

        if provider == "groq" and settings.groq_api_key.strip():
            url = "https://api.groq.com/openai/v1/chat/completions"
            messages = [{"role": "system", "content": system_prompt}] + history
            headers = {
                "Authorization": f"Bearer {settings.groq_api_key.strip()}",
                "Content-Type": "application/json",
            }
            candidate_models = [groq_model] + [
                m for m in _GROQ_FALLBACK_MODELS if m != groq_model
            ]
            now = time.monotonic()
            for model_name in candidate_models:
                if now < _groq_model_cooldowns.get(model_name, 0.0):
                    continue
                try:
                    payload = {
                        "model": model_name,
                        "messages": messages,
                        "temperature": temperature,
                        "max_tokens": max(max_tokens, 1024) if "gpt-oss" in model_name else max_tokens,
                    }
                    if "gpt-oss" in model_name:
                        payload["reasoning_effort"] = "low"
                    resp = await client.post(url, headers=headers, json=payload)
                    if resp.status_code == 429:
                        _groq_model_cooldowns[model_name] = time.monotonic() + _GROQ_429_COOLDOWN_SECONDS
                        print(f"[LLM] Groq 429 on {model_name}; failing over to next model")
                        continue
                    resp.raise_for_status()
                    data = resp.json()
                    raw = str(data["choices"][0]["message"]["content"]).strip()
                    if raw and not _looks_like_refusal(raw):
                        return raw, f"groq:{model_name}"
                    if raw:
                        print(f"[LLM] Groq refusal on {model_name}; failing over to next model")
                except Exception as exc:
                    print(f"[LLM] Groq error on {model_name}: {exc}")
                    _groq_model_cooldowns[model_name] = time.monotonic() + 30.0
                    continue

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
