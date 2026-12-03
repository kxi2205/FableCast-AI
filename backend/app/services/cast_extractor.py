import html
import json
import re
from collections import Counter
from typing import Any

from app.models.story import StoryChapter, StoryRole
from app.services.llm_router import generate_raw_text

VALID_SLOTS = {"male_lead", "female_lead", "supporting", "antagonist", "custom"}
STOP_WORDS = {
    "The", "A", "An", "In", "On", "At", "To", "For", "From", "With", "And", "But", "Or",
    "Nor", "Yet", "So", "He", "She", "They", "It", "We", "You", "I", "His", "Her", "Their",
    "This", "That", "These", "Those", "Chapter", "Part", "Scene", "Prologue", "Epilogue",
    "When", "Where", "While", "After", "Before", "Suddenly", "Finally", "However", "Still",
    "Inside", "Outside", "Above", "Below", "Beneath", "Across", "Through", "Under", "Over",
    "Maybe", "Perhaps", "Never", "Always", "Then", "There", "Here", "Now", "Just", "Even",
}


def strip_html_to_text(raw_html: str) -> str:
    if not raw_html:
        return ""
    text = re.sub(r"</(p|div|h1|h2|h3|blockquote|li|br)>", "\n", raw_html, flags=re.IGNORECASE)
    text = re.sub(r"<br\s*/?>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", "", text)
    text = html.unescape(text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _extract_json_object(raw: str) -> dict[str, Any] | None:
    cleaned = raw.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, flags=re.DOTALL)
    candidate = fence.group(1) if fence else cleaned
    if not candidate.startswith("{"):
        brace = re.search(r"\{.*\}", candidate, flags=re.DOTALL)
        if brace:
            candidate = brace.group(0)
    try:
        parsed = json.loads(candidate)
        return parsed if isinstance(parsed, dict) else None
    except (json.JSONDecodeError, TypeError):
        return None


def _heuristic_extract(chapter_text: str, existing_names: set[str]) -> dict[str, Any]:
    """Fast zero-API fallback for offline/demo mode or tests."""
    # Look for dialogue tags & capitalized character names
    candidates: list[str] = []
    # Pattern 1: "Name said/whispered/asked/replied/smiled/stepped/looked"
    action_verbs = (
        r"(?:said|asked|replied|whispered|murmured|shouted|laughed|smiled|frowned|"
        r"glanced|looked|stepped|turned|sighed|nodded|paused|answered|declared|scoffed)"
    )
    for m in re.finditer(rf"\b([A-Z][a-z]{{2,18}}(?:\s+[A-Z][a-z]{{2,18}})?)\s+{action_verbs}\b", chapter_text):
        candidates.append(m.group(1).strip())
    for m in re.finditer(rf"\b{action_verbs}\s+([A-Z][a-z]{{2,18}})\b", chapter_text):
        candidates.append(m.group(1).strip())

    # Pattern 2: Repeated capitalized words mid-sentence
    for m in re.finditer(r"(?<=[a-z,;]\s)([A-Z][a-z]{2,18})\b", chapter_text):
        word = m.group(1).strip()
        if word not in STOP_WORDS:
            candidates.append(word)

    counts = Counter(c for c in candidates if c not in STOP_WORDS and c.split()[0] not in STOP_WORDS)
    detected_chars: list[dict[str, Any]] = []
    for idx, (name, _freq) in enumerate(counts.most_common(6)):
        if name.lower() in existing_names:
            continue
        slot = "male_lead" if idx == 0 else ("female_lead" if idx == 1 else "supporting")
        role_label = {
            "male_lead": "Lead Character",
            "female_lead": "Co-Lead Character",
            "supporting": "Supporting Character",
        }[slot]
        detected_chars.append(
            {
                "character_name": name,
                "aliases": [],
                "slot_type": slot,
                "role_name": role_label,
                "role_description": f"Character appearing in the chapter ({name}).",
                "plot_function": "Active participant in the chapter's events.",
                "default_personality": "Expressive and driven by the chapter's unfolding conflict.",
                "default_backstory": "",
            }
        )

    paragraphs = [p.strip() for p in chapter_text.split("\n") if len(p.strip()) > 35]
    beats = [p[:180].rstrip() + ("..." if len(p) > 180 else "") for p in paragraphs[:4]]
    return {"characters": detected_chars, "plot_beats": beats}


async def scan_chapter_for_cast(
    chapter_title: str,
    chapter_text: str,
    existing_roles: list[StoryRole],
) -> tuple[list[dict[str, Any]], list[str], str]:
    """
    Incremental per-chapter cast & plot-beat scanner.
    Analyzes ONLY the target chapter against existing roles to stay fast and cheap.
    """
    clean_text = chapter_text.strip()
    if len(clean_text) < 25:
        return [], [], "skipped"

    existing_summary = [
        {
            "character_name": r.character_name,
            "aliases": r.aliases or [],
            "slot_type": r.slot_type,
            "role_name": r.role_name,
        }
        for r in existing_roles
    ]

    system_prompt = (
        "You are an editorial story analyst for Fablecast AI. "
        "Your job is to inspect ONE story chapter and extract:\n"
        "1. Named characters present in this chapter (distinguishing leads, supporting cast, and antagonists).\n"
        "2. 2 to 5 concise plot beats summarizing what happens in this chapter.\n"
        "Match characters against the existing cast list when aliases refer to the same person "
        "(e.g. 'Lord Vance' and 'Vance' are the same character).\n"
        "Return ONLY valid JSON with this exact schema:\n"
        "{\n"
        '  "characters": [\n'
        "    {\n"
        '      "character_name": "Full or primary name",\n'
        '      "aliases": ["Nickname", "Title"],\n'
        '      "slot_type": "male_lead | female_lead | supporting | antagonist | custom",\n'
        '      "role_name": "Short role label like Male Lead, Rival Detective, Mentor",\n'
        '      "role_description": "1-2 sentences describing their place in the story",\n'
        '      "plot_function": "What narrative purpose they serve",\n'
        '      "default_personality": "Comma-separated personality traits observed in the text",\n'
        '      "default_backstory": "Any backstory hinted in the chapter"\n'
        "    }\n"
        "  ],\n"
        '  "plot_beats": ["Beat 1...", "Beat 2..."]\n'
        "}"
    )

    user_prompt = (
        f"Chapter Title: {chapter_title}\n"
        f"Existing Known Cast: {json.dumps(existing_summary)}\n\n"
        f"Chapter Text:\n{clean_text[:14000]}"
    )

    raw, provider = await generate_raw_text(
        system_prompt=system_prompt,
        history=[{"role": "user", "content": user_prompt}],
        max_tokens=1400,
        temperature=0.3,
    )

    parsed = _extract_json_object(raw) if raw else None
    if parsed is None:
        existing_names = set()
        for r in existing_roles:
            existing_names.add(r.character_name.lower())
            for a in (r.aliases or []):
                existing_names.add(str(a).lower())
        parsed = _heuristic_extract(clean_text, existing_names)
        provider = "heuristic"

    raw_chars = parsed.get("characters") if isinstance(parsed.get("characters"), list) else []
    normalized_chars: list[dict[str, Any]] = []
    for c in raw_chars[:12]:
        if not isinstance(c, dict):
            continue
        cname = str(c.get("character_name", "")).strip()
        if not cname:
            continue
        slot = str(c.get("slot_type", "supporting")).lower().strip()
        if slot not in VALID_SLOTS:
            slot = "supporting"
        normalized_chars.append(
            {
                "character_name": cname[:80],
                "aliases": [str(a).strip()[:60] for a in (c.get("aliases") or []) if str(a).strip()][:6],
                "slot_type": slot,
                "role_name": str(c.get("role_name") or slot.replace("_", " ").title()).strip()[:80],
                "role_description": str(c.get("role_description") or "").strip()[:1000],
                "plot_function": str(c.get("plot_function") or "").strip()[:1000],
                "default_personality": str(c.get("default_personality") or "").strip()[:1500],
                "default_backstory": str(c.get("default_backstory") or "").strip()[:2000],
            }
        )

    raw_beats = parsed.get("plot_beats") if isinstance(parsed.get("plot_beats"), list) else []
    beats = [str(b).strip()[:400] for b in raw_beats if str(b).strip()][:8]
    return normalized_chars, beats, provider


def match_existing_role(candidate_name: str, candidate_aliases: list[str], existing_roles: list[StoryRole]) -> StoryRole | None:
    keys = {candidate_name.strip().lower()} | {a.strip().lower() for a in candidate_aliases if a.strip()}
    for role in existing_roles:
        role_keys = {role.character_name.strip().lower()} | {
            str(a).strip().lower() for a in (role.aliases or []) if str(a).strip()
        }
        if keys & role_keys:
            return role
        # Partial first-name/last-name match if one is a multi-word version of the other
        for k in keys:
            for rk in role_keys:
                if len(k) >= 4 and len(rk) >= 4 and (k in rk.split() or rk in k.split()):
                    return role
    return None
