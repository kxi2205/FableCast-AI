import json
import re
from dataclasses import dataclass
from typing import Optional

import httpx

from app.core.config import get_settings
from app.models.character import CharacterBot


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
                    blocks.append(
                        OutputBlock(
                            sender_type="narrator",
                            message_type="narration",
                            speaker_name="Scene",
                            content=content,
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


async def _call_gemini(
    api_key: str,
    model: str,
    system_prompt: str,
    history: list[dict[str, str]],
) -> str:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    contents = [
        {
            "role": "model" if msg["role"] == "assistant" else "user",
            "parts": [{"text": msg["content"]}],
        }
        for msg in history
    ]
    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": contents,
        "generationConfig": {
            "temperature": 0.85,
            "maxOutputTokens": 650,
        },
    }
    async with httpx.AsyncClient(timeout=35.0) as client:
        resp = await client.post(url, params={"key": api_key}, json=payload)
        resp.raise_for_status()
        data = resp.json()
    candidates = data.get("candidates") or []
    parts = candidates[0]["content"]["parts"] if candidates else []
    return "".join(str(p.get("text", "")) for p in parts).strip()


async def _call_groq(
    api_key: str,
    model: str,
    system_prompt: str,
    history: list[dict[str, str]],
) -> str:
    url = "https://api.groq.com/openai/v1/chat/completions"
    messages = [{"role": "system", "content": system_prompt}] + history
    payload = {
        "model": model,
        "messages": messages,
        "temperature": 0.85,
        "max_tokens": 650,
    }
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=35.0) as client:
        resp = await client.post(url, headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()
    return str(data["choices"][0]["message"]["content"]).strip()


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
        order = ["gemini", "groq"]
    elif configured in ("gemini", "groq"):
        order = [configured]
    else:
        order = []

    for provider in order:
        if provider == "gemini" and settings.gemini_api_key.strip():
            try:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{gemini_model}:generateContent"
                contents = [
                    {
                        "role": "model" if msg["role"] == "assistant" else "user",
                        "parts": [{"text": msg["content"]}],
                    }
                    for msg in history
                ]
                payload = {
                    "system_instruction": {"parts": [{"text": system_prompt}]},
                    "contents": contents,
                    "generationConfig": {
                        "temperature": temperature,
                        "maxOutputTokens": max_tokens,
                    },
                }
                async with httpx.AsyncClient(timeout=40.0) as client:
                    resp = await client.post(
                        url, params={"key": settings.gemini_api_key.strip()}, json=payload
                    )
                    resp.raise_for_status()
                    data = resp.json()
                candidates = data.get("candidates") or []
                parts = candidates[0]["content"]["parts"] if candidates else []
                raw = "".join(str(p.get("text", "")) for p in parts).strip()
                if raw:
                    return raw, f"gemini:{gemini_model}"
            except Exception:
                continue

        if provider == "groq" and settings.groq_api_key.strip():
            try:
                url = "https://api.groq.com/openai/v1/chat/completions"
                messages = [{"role": "system", "content": system_prompt}] + history
                payload = {
                    "model": groq_model,
                    "messages": messages,
                    "temperature": temperature,
                    "max_tokens": max_tokens,
                }
                headers = {
                    "Authorization": f"Bearer {settings.groq_api_key.strip()}",
                    "Content-Type": "application/json",
                }
                async with httpx.AsyncClient(timeout=40.0) as client:
                    resp = await client.post(url, headers=headers, json=payload)
                    resp.raise_for_status()
                    data = resp.json()
                raw = str(data["choices"][0]["message"]["content"]).strip()
                if raw:
                    return raw, f"groq:{groq_model}"
            except Exception:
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
