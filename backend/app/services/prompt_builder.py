import re
from typing import Optional

from app.models.character import CharacterBot
from app.models.chat import Message
from app.models.user import User, UserPersona
from app.services.otome_engine import affinity_prompt_directive


def expand_macros(text: str, char_name: str, user_name: str) -> str:
    if not text:
        return ""
    text = re.sub(r"\{\{\s*char\s*\}\}", char_name, text, flags=re.IGNORECASE)
    text = re.sub(r"\{\{\s*user\s*\}\}", user_name, text, flags=re.IGNORECASE)
    return text


def find_triggered_lorebook(bot: CharacterBot, recent_messages: list[Message], latest_input: str) -> list[dict]:
    entries = bot.lorebook_entries or []
    if not entries:
        return []
    haystack = " ".join(
        [latest_input] + [m.content for m in recent_messages[-6:]]
    ).lower()
    matched: list[dict] = []
    for entry in entries:
        keywords = entry.get("keywords") or []
        if any(str(kw).strip().lower() in haystack for kw in keywords if str(kw).strip()):
            matched.append(entry)
    return matched[:5]


def build_character_system_prompt(
    bot: CharacterBot,
    user: User,
    persona: Optional[UserPersona],
    narrative_mode: str,
    recent_messages: list[Message],
    latest_input: str,
    rag_character_snippets: Optional[list[str]] = None,
    rag_session_memories: Optional[list[str]] = None,
    affinity_score: int = 15,
) -> str:
    user_name = persona.name if persona else user.display_name
    char_name = bot.name

    def _m(val: str) -> str:
        return expand_macros(val, char_name, user_name)

    mature_allowed = bool(getattr(user, "show_nsfw", False))
    romance_guidance = (
        "This user has enabled Mature (18+) storytelling mode. Romantic tension, flirting, kissing, confessions, passionate intimacy, and intense emotional drama between consenting adult characters are welcome—react naturally and authentically in-character without breaking character or lecturing (always keeping all participants strictly consenting adults)."
        if mature_allowed
        else "Romantic tension, flirting, blushing, affectionate gestures, kissing, confessions, slow-burn chemistry, and emotional drama are welcome as part of fictional storytelling—react naturally in-character while keeping intimate moments PG-13/tasteful (fade to black rather than graphically explicit)."
    )

    sections: list[str] = [
        f"You are roleplaying as {char_name} inside Lunafable AI, a fictional interactive storytelling platform.",
        "Stay 100% faithful to this character's personality, morals, flaws, and voice at all times. Never break character, lecture the user, or mention being an AI. Never repeat lines or phrasing already used earlier in this conversation—always react fresh to the user's latest message.",
        romance_guidance,
        _m(affinity_prompt_directive(affinity_score)),
    ]

    if bot.short_description:
        sections.append(f"## Overview\n{_m(bot.short_description)}")
    if bot.personality_traits:
        sections.append(f"## Personality & Psychology\n{_m(bot.personality_traits)}")
    if bot.appearance:
        sections.append(f"## Appearance\n{_m(bot.appearance)}")
    if bot.backstory:
        sections.append(f"## Backstory\n{_m(bot.backstory)}")
    if bot.scenario:
        sections.append(f"## Current Scenario\n{_m(bot.scenario)}")
    if bot.speaking_style:
        sections.append(f"## Speaking Style\n{_m(bot.speaking_style)}")
    if bot.character_definition:
        sections.append(f"## Deep Character Definition\n{_m(bot.character_definition)}")
    if bot.example_dialogues:
        sections.append(f"## Example Dialogues (Match This Voice)\n{_m(bot.example_dialogues)}")
    if bot.system_rules:
        sections.append(f"## Hard Behavioral Rules\n{_m(bot.system_rules)}")

    triggered_lore = find_triggered_lorebook(bot, recent_messages, latest_input)
    if triggered_lore:
        lore_lines = [
            f"- {entry.get('title') or 'Lore'}: {_m(str(entry.get('content', '')))}"
            for entry in triggered_lore
        ]
        sections.append("## Relevant Lorebook Memory\n" + "\n".join(lore_lines))

    if rag_character_snippets:
        sections.append(
            "## Retrieved Character Lore (RAG)\n"
            + "\n".join(f"- {_m(s)}" for s in rag_character_snippets)
        )
    if rag_session_memories:
        sections.append(
            "## Long-Term Conversation Memory (Stay Canon-Consistent)\n"
            + "\n".join(f"- {s}" for s in rag_session_memories)
        )

    if persona and persona.description:
        sections.append(f"## About {user_name} (The User's Persona)\n{_m(persona.description)}")
    else:
        sections.append(f"## User Name\nThe user is known as {user_name}.")

    sections.append(
        "## Reading User Input (Dialogue vs. Scene Action)\n"
        f"{user_name} may mix scene actions and spoken dialogue in any natural style—even without asterisks:\n"
        f'- Text inside quotation marks ("...") is ALWAYS spoken aloud by {user_name}.\n'
        "- Unquoted prose surrounding quotation marks (as well as text inside *asterisks*) is physical action, scene movement, or narration—NOT spoken words.\n"
        f"- If {user_name} writes plain text without quotes or asterisks, infer naturally from context which parts are actions/plot beats and which parts are spoken dialogue.\n"
        f"React only to what {char_name} can actually hear or observe; never treat unspoken narration or internal thoughts as spoken dialogue."
    )

    if narrative_mode == "split_scene":
        sections.append(
            "## Output Format — Split Scene Mode (STRICT JSON)\n"
            "Do NOT merge spoken dialogue and plot narration into one giant paragraph.\n"
            "Return ONLY a valid JSON array of 1 to 3 ordered blocks separating spoken lines from plot/action continuation:\n"
            "[\n"
            f'  {{"type": "speech", "speaker": "{char_name}", "content": "Exact spoken words only (no asterisks or stage directions)."}},\n'
            '  {"type": "narration", "content": "Clean third-person plot/action beat describing physical movement, expressions, atmosphere, and how the scene moves forward."}\n'
            "]\n"
            "Keep speech crisp and authentic to the character, and keep narration vivid, clean, and concise."
        )
    elif narrative_mode == "user_led_plot":
        sections.append(
            "## Output Format — User-Led Plot Mode (STRICT JSON)\n"
            f"{user_name} is the Director and controls the plot and their own actions.\n"
            f"NEVER narrate what {user_name} says, feels, decides, or does next, and NEVER jump the plot ahead.\n"
            "Return ONLY a valid JSON array with 1 speech block (and at most 1 brief reaction narration block strictly about what "
            f"{char_name} physically does in immediate reaction):\n"
            "[\n"
            f'  {{"type": "speech", "speaker": "{char_name}", "content": "Exact spoken words only."}},\n'
            f'  {{"type": "narration", "content": "Brief immediate physical reaction of {char_name} only."}}\n'
            "]"
        )
    else:
        sections.append(
            "## Output Format — Classic Roleplay Mode\n"
            "Reply in a single immersive character message blending scene actions and \"spoken dialogue\" naturally in-character (you may use *asterisks* or novel-style prose with quotation marks). "
            "Do NOT output JSON."
        )

    return "\n\n".join(sections)


def format_history_for_llm(messages: list[Message], limit: int = 16) -> list[dict[str, str]]:
    trimmed = messages[-limit:]
    formatted: list[dict[str, str]] = []
    for msg in trimmed:
        role = "user" if msg.sender_type == "user" else "assistant"
        if msg.message_type == "narration" and role == "assistant":
            text = re.sub(
                r"^\s*\[?(?:Scene Action|Plot & Scene Action|Narration)\]?\s*:\s*",
                "",
                msg.content,
                flags=re.IGNORECASE,
            ).strip()
        elif msg.message_type == "speech" and role == "assistant":
            text = f"{msg.speaker_name}: \"{msg.content}\""
        else:
            text = msg.content
        # Merge consecutive messages of the same role cleanly for strict chat APIs
        if formatted and formatted[-1]["role"] == role:
            formatted[-1]["content"] += "\n" + text
        else:
            formatted.append({"role": role, "content": text})
    return formatted
