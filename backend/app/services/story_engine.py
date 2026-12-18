import json
import re
from dataclasses import dataclass
from typing import Optional

from app.models.character import CharacterBot
from app.models.chat import Message
from app.models.story import Story, StoryRole
from app.models.user import User, UserPersona
from app.services.llm_router import generate_raw_text
from app.services.prompt_builder import expand_macros, format_history_for_llm


@dataclass
class ResolvedCastMember:
    role: StoryRole
    bot: Optional[CharacterBot]
    is_user_role: bool
    active_name: str
    avatar_url: str
    is_recast: bool


@dataclass
class StoryOutputBlock:
    sender_type: str  # character | narrator
    message_type: str  # speech | narration | classic_rp
    speaker_name: str
    role_id: Optional[str]
    character_bot_id: Optional[str]
    content: str


def resolve_story_cast(
    story: Story,
    cast_assignments: dict[str, Optional[str]],
    bots_by_id: dict[str, CharacterBot],
    user_role_id: Optional[str],
    user_display_name: str,
) -> list[ResolvedCastMember]:
    resolved: list[ResolvedCastMember] = []
    for role in story.roles:
        is_user = user_role_id == role.id
        assigned_bot_id = cast_assignments.get(role.id) if not is_user else None
        bot = bots_by_id.get(assigned_bot_id) if assigned_bot_id else None

        if is_user:
            active_name = user_display_name
            avatar = f"https://api.dicebear.com/9.x/avataaars/svg?seed={user_display_name}&backgroundColor=312e81"
        elif bot:
            active_name = bot.name
            avatar = (
                bot.avatar_url
                or f"https://api.dicebear.com/9.x/avataaars/svg?seed={bot.name}&backgroundColor=1e1b4b"
            )
        else:
            active_name = role.character_name
            avatar = f"https://api.dicebear.com/9.x/avataaars/svg?seed={role.character_name}&backgroundColor=27272a"

        resolved.append(
            ResolvedCastMember(
                role=role,
                bot=bot,
                is_user_role=is_user,
                active_name=active_name,
                avatar_url=avatar,
                is_recast=bot is not None,
            )
        )
    return resolved


def build_story_system_prompt(
    story: Story,
    cast: list[ResolvedCastMember],
    user: User,
    persona: Optional[UserPersona],
    narrative_mode: str,
    current_chapter_index: int,
    rag_story_snippets: Optional[list[str]] = None,
    rag_character_snippets: Optional[list[str]] = None,
    rag_session_memories: Optional[list[str]] = None,
    include_opening_excerpt: bool = True,
) -> str:
    user_name = persona.name if persona else user.display_name
    chapters = story.chapters or []
    active_chapter = (
        chapters[current_chapter_index]
        if 0 <= current_chapter_index < len(chapters)
        else (chapters[0] if chapters else None)
    )

    mature_allowed = bool(getattr(user, "show_nsfw", False))
    tone_rule = (
        "This user has enabled Mature (18+) storytelling mode. Dramatic conflict, dark fantasy, rivals, obsessive tension, romance, kissing, and intense adult themes between consenting adult characters are welcome—play them authentically in-character without lecturing or breaking character."
        if mature_allowed
        else "Dramatic conflict, action, fantasy, romance, flirting, kissing, and emotional tension are core parts of fictional storytelling—play them vividly in-character while keeping intimate scenes PG-13/tasteful."
    )

    sections: list[str] = [
        f'You are the Interactive Story Director and Cast Ensemble for "{story.title}" on Lunafable AI, a fictional interactive storytelling platform.',
        tone_rule,
        "CORE DIRECTIVE — PERSONALITY-DRIVEN PLOT ADAPTATION:\n"
        "- Some roles in this story have been RECAST with guest character bots from across the platform, while unfilled roles use the author's default characters.\n"
        "- Every RECAST character MUST stay 100% faithful to their OWN personality, morals, flaws, backstory, and speaking style.\n"
        "- If a recast character's authentic personality would make them react differently than the original story script expects, ORGANICALLY ADAPT the scene, dialogue, and downstream plot beats so the story evolves logically around who they truly are!\n"
        "- ACTIVE PLOT PACING & STRICT FORWARD-ONLY PROGRESSION:\n"
        "  1. Follow the active chapter's Original Plot Anchor Beats strictly in forward order. Never stall waiting for the user to do an NPC's job — have NPCs actually perform announcements, drawings, reveals, or inciting events.\n"
        "  2. NEVER replay, re-draw, re-announce, or loop back to ANY event or plot beat that ALREADY occurred earlier in the conversation history or Playthrough Long-Term Memory! Treat already-played beats as COMPLETED and advance strictly FORWARD to the NEXT unplayed beat.\n"
        "  3. Once all major beats of the current chapter have already happened, move forward into the aftermath / transition toward the next chapter instead of restarting earlier beats.\n"
        "- CANONICAL RELATIONSHIPS RULE: Strictly obey every character's canonical relationships (siblings, parents, allies, rivals) from the Cast list and story lore. If the user is playing a canonical role (e.g. Female Lead), the user IS that character in all relationships — NEVER assign the user's family members or relationships to a different cast member!\n"
        "- ANTI-REPETITION RULE: NEVER repeat dialogue, threats, or plot beats already spoken earlier in the conversation history. Always react directly to the user's latest message and advance the scene forward with fresh lines.",
    ]

    if story.synopsis:
        sections.append(f"## Story Synopsis ({story.genre.title()})\n{story.synopsis}")
    if story.world_lore:
        sections.append(f"## World & Lore\n{story.world_lore}")

    if active_chapter:
        chapter_info = [f"Active Chapter: Chapter {active_chapter.chapter_number} — {active_chapter.title}"]
        if active_chapter.extracted_plot_beats:
            beats_str = "\n".join(f"- {b}" for b in active_chapter.extracted_plot_beats)
            chapter_info.append(f"Original Plot Anchor Beats (adapt organically to the cast!):\n{beats_str}")
        if include_opening_excerpt and active_chapter.content_text:
            chapter_info.append(f"Original Scene Excerpt (for tone & setting reference):\n{active_chapter.content_text[:1200]}")
        sections.append("## Story Plot Anchor\n" + "\n\n".join(chapter_info))

    # Build Active Cast Dossiers (prioritize user role + recast bots + top 8 roles; compact summary for huge casts)
    prioritized = sorted(
        cast,
        key=lambda m: (0 if m.is_user_role else (1 if m.bot else 2)),
    )
    detailed_cast = prioritized[:10]
    overflow_cast = prioritized[10:]

    cast_lines: list[str] = []
    for member in detailed_cast:
        role = member.role
        slot_label = role.role_name or role.slot_type.replace("_", " ").title()
        if member.is_user_role:
            persona_desc = f" ({persona.description[:220]})" if persona and persona.description else ""
            canon_note = (
                f" — playing canonical character '{role.character_name}'"
                if role.character_name and role.character_name.lower() != user_name.lower()
                else ""
            )
            cast_lines.append(
                f"- [{slot_label} — PLAYED BY THE USER: {user_name}{canon_note}{persona_desc}]\n"
                f"  Role in Story: {(role.role_description or role.plot_function)[:300]}\n"
                f"  CRITICAL: All canonical relationships belonging to '{role.character_name or slot_label}' belong to {user_name}. Never speak or act on behalf of {user_name}."
            )
        elif member.bot:
            bot = member.bot
            cast_lines.append(
                f"- [{slot_label} — RECAST WITH GUEST CHARACTER: {bot.name} (replacing default '{role.character_name}')]\n"
                f"  Story Role: {(role.role_description or role.plot_function)[:260]}\n"
                f"  Guest Personality: {expand_macros((bot.personality_traits or bot.short_description)[:320], bot.name, user_name)}\n"
                f"  Guest Backstory: {expand_macros((bot.backstory or '')[:320], bot.name, user_name)}\n"
                f"  Guest Speaking Style: {expand_macros((bot.speaking_style or '')[:220], bot.name, user_name)}\n"
                f"  Guest Rules: {expand_macros((bot.system_rules or '')[:220], bot.name, user_name)}"
            )
        else:
            cast_lines.append(
                f"- [{slot_label} — AUTHOR DEFAULT CHARACTER: {role.character_name}]\n"
                f"  Story Role: {(role.role_description or role.plot_function)[:260]}\n"
                f"  Personality: {(role.default_personality or '')[:260]}\n"
                f"  Backstory: {(role.default_backstory or '')[:260]}"
            )

    if overflow_cast:
        extra_entries = []
        for m in overflow_cast[:25]:
            brief = (m.role.role_description or m.role.plot_function or "").strip()[:80]
            if brief:
                extra_entries.append(f"{m.active_name} ({m.role.role_name}: {brief})")
            else:
                extra_entries.append(f"{m.active_name} ({m.role.role_name})")
        cast_lines.append("- [Additional Supporting Cast in World]: " + "; ".join(extra_entries))

    if not any(m.is_user_role for m in cast):
        persona_desc = f" — {persona.description}" if persona and persona.description else ""
        cast_lines.append(
            f"- [Reader / Participant — THE USER: {user_name}{persona_desc}]\n"
            f"  CRITICAL: Never speak or make choices for {user_name}."
        )

    sections.append("## Active Cast\n" + "\n\n".join(cast_lines))

    if rag_story_snippets:
        sections.append(
            "## Retrieved Story / Book Context (Maintain Canon Continuity)\n"
            + "\n".join(f"- {s[:450]}" for s in rag_story_snippets[:2])
        )
    if rag_character_snippets:
        sections.append(
            "## Retrieved Guest Cast Backstory & Lore\n"
            + "\n".join(f"- {s[:400]}" for s in rag_character_snippets[:2])
        )
    if rag_session_memories:
        sections.append(
            "## Playthrough Long-Term Memory (Earlier Events in This Run)\n"
            + "\n".join(f"- {s[:400]}" for s in rag_session_memories[:3])
        )

    ai_names = [m.active_name for m in cast if not m.is_user_role]
    names_hint = ", ".join(ai_names) if ai_names else "Narrator"

    sections.append(
        "## Reading User Input (Dialogue vs. Scene Action)\n"
        f"{user_name} may write actions and spoken dialogue in any natural style—even without asterisks:\n"
        f'- Text inside quotation marks ("...") is ALWAYS spoken aloud by {user_name}.\n'
        "- Unquoted prose around quotation marks (or text inside *asterisks*) is scene action, movement, or plot narration—NOT spoken aloud.\n"
        f"- If {user_name} writes plain text without quotes or asterisks, infer naturally from context what is spoken vs. narrated.\n"
        "Cast characters must only hear spoken dialogue and observe visible actions."
    )

    if narrative_mode == "split_scene":
        sections.append(
            "## Output Format — Split Scene Mode (STRICT JSON)\n"
            "Keep spoken lines and plot narration cleanly separated! Do NOT dump everything into one giant bubble.\n"
            f"Available AI speakers: {names_hint}.\n"
            "Return ONLY a valid JSON array of 2 to 4 ordered blocks mixing crisp character speech bubbles and plot/action continuation bubbles:\n"
            "[\n"
            '  {"type": "speech", "speaker": "Exact Active Character Name", "content": "Spoken dialogue only (no asterisks)."},\n'
            '  {"type": "narration", "content": "Clean third-person plot/action beat showing movement, reactions, and how the plot adapts and unfolds."}\n'
            "]"
        )
    elif narrative_mode == "user_led_plot":
        sections.append(
            "## Output Format — User-Led Plot Mode (STRICT JSON)\n"
            f"{user_name} is the Director controlling plot pacing and their own actions.\n"
            f"NEVER narrate {user_name}'s actions or jump the story ahead without {user_name}.\n"
            f"Available AI speakers: {names_hint}.\n"
            "Return ONLY a valid JSON array of 1 to 2 blocks with ONLY the cast character(s)' immediate spoken reaction and an optional brief physical reaction:\n"
            "[\n"
            '  {"type": "speech", "speaker": "Exact Active Character Name", "content": "Spoken dialogue only."},\n'
            '  {"type": "narration", "content": "Brief immediate physical reaction of the cast character(s) only."}\n'
            "]"
        )
    else:
        sections.append(
            "## Output Format — Classic Roleplay Mode\n"
            "Write a cohesive scene reply blending scene narration/actions and \"spoken character dialogue\" naturally. Do NOT output JSON."
        )

    return "\n\n".join(sections)


def _match_speaker_to_cast(
    speaker_name: str, cast: list[ResolvedCastMember]
) -> Optional[ResolvedCastMember]:
    s = speaker_name.strip().lower()
    for m in cast:
        if m.is_user_role:
            continue
        if m.active_name.lower() == s or m.role.character_name.lower() == s:
            return m
    for m in cast:
        if m.is_user_role:
            continue
        if s in m.active_name.lower() or m.active_name.lower().split()[0] == s:
            return m
    return next((m for m in cast if not m.is_user_role), None)


def _extract_json_items(raw_text: str) -> list[dict]:
    """Resiliently parses JSON arrays, single objects, or truncated JSON arrays of {type, speaker, content}."""
    cleaned = raw_text.strip()
    fence = re.search(r"```(?:json)?\s*([\[{].*?)(?:```|$)", cleaned, flags=re.DOTALL)
    candidate = fence.group(1).strip() if fence else cleaned

    # Try normal load, then auto-close a missing trailing ']' or '}]'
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

    for att in attempts:
        try:
            parsed = json.loads(att)
            if isinstance(parsed, dict):
                return [parsed]
            if isinstance(parsed, list):
                return [x for x in parsed if isinstance(x, dict)]
        except (json.JSONDecodeError, TypeError):
            continue

    # Last-resort object-by-object regex extraction so truncated JSON never leaks into UI
    items: list[dict] = []
    for m in re.finditer(r"\{[^{}]*\"content\"\s*:\s*\"(?:\\.|[^\"\\])*\"[^{}]*\}", cleaned, flags=re.DOTALL):
        try:
            obj = json.loads(m.group(0))
            if isinstance(obj, dict):
                items.append(obj)
        except (json.JSONDecodeError, TypeError):
            continue
    return items


def _is_useless_raw(raw_text: str) -> bool:
    s = re.sub(r"```(?:json)?|```", "", (raw_text or "")).strip()
    if not s or s in ("[]", "{}", "null", '""', "''", "[ ]", "{ }"):
        return True
    alnum = re.findall(r"[A-Za-z0-9]", s)
    if len(alnum) < 3:
        return True
    # Reject bare 1-2 word glitches like "AQUA" when not valid JSON
    if not s.startswith(("[", "{")) and len(s.split()) < 3:
        return True
    return False


def _parse_story_blocks(
    raw_text: str, cast: list[ResolvedCastMember], narrative_mode: str
) -> list[StoryOutputBlock]:
    cleaned = raw_text.strip()
    if _is_useless_raw(cleaned):
        return []
    primary = next((m for m in cast if not m.is_user_role), None)

    if narrative_mode == "classic_rp":
        return [
            StoryOutputBlock(
                sender_type="character" if primary else "narrator",
                message_type="classic_rp",
                speaker_name=primary.active_name if primary else "Narrator",
                role_id=primary.role.id if primary else None,
                character_bot_id=primary.bot.id if primary and primary.bot else None,
                content=cleaned,
            )
        ]

    parsed_items = _extract_json_items(cleaned)
    if parsed_items:
        blocks: list[StoryOutputBlock] = []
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
                if not clean_narration or len(clean_narration.split()) < 3:
                    continue
                blocks.append(
                    StoryOutputBlock(
                        sender_type="narrator",
                        message_type="narration",
                        speaker_name="Scene",
                        role_id=None,
                        character_bot_id=None,
                        content=clean_narration,
                    )
                )
            else:
                raw_speaker = str(item.get("speaker") or "").strip()
                clean_speech = content.strip('"').strip()
                if not clean_speech or (
                    len(clean_speech.split()) == 1
                    and clean_speech.lower() == raw_speaker.lower()
                ):
                    continue
                matched = _match_speaker_to_cast(raw_speaker, cast)
                blocks.append(
                    StoryOutputBlock(
                        sender_type="character",
                        message_type="speech",
                        speaker_name=matched.active_name if matched else (raw_speaker or "Character"),
                        role_id=matched.role.id if matched else None,
                        character_bot_id=matched.bot.id if matched and matched.bot else None,
                        content=clean_speech,
                    )
                )
        if blocks:
            return blocks
        # Valid JSON existed but every item was empty/single-word garbage — never fall through to raw JSON
        return []

    if _is_useless_raw(cleaned) or cleaned.startswith(("[", "{")):
        return []

    return [
        StoryOutputBlock(
            sender_type="narrator",
            message_type="narration",
            speaker_name="Scene",
            role_id=None,
            character_bot_id=None,
            content=cleaned,
        )
    ]


def _demo_story_blocks(
    story: Story,
    cast: list[ResolvedCastMember],
    user_name: str,
    user_message: str,
    narrative_mode: str,
) -> list[StoryOutputBlock]:
    ai_cast = [m for m in cast if not m.is_user_role]
    lead = ai_cast[0] if ai_cast else None
    second = ai_cast[1] if len(ai_cast) > 1 else None

    snippet = user_message.strip()[:85]
    if narrative_mode == "classic_rp" and lead:
        return [
            StoryOutputBlock(
                sender_type="character",
                message_type="classic_rp",
                speaker_name=lead.active_name,
                role_id=lead.role.id,
                character_bot_id=lead.bot.id if lead.bot else None,
                content=(
                    f"*{lead.active_name} steps into the scene of {story.title}, reacting unmistakably true to their own nature.* "
                    f'"If we are playing this your way, {user_name}, then "{snippet}" just changed everything on the board."'
                ),
            )
        ]

    blocks: list[StoryOutputBlock] = []
    if lead:
        recast_note = (
            "I don't care how this script was supposed to go—I do things my own way."
            if lead.is_recast
            else "We don't have much time before the others notice."
        )
        blocks.append(
            StoryOutputBlock(
                sender_type="character",
                message_type="speech",
                speaker_name=lead.active_name,
                role_id=lead.role.id,
                character_bot_id=lead.bot.id if lead.bot else None,
                content=f'{user_name}, "{snippet}" changes the entire plan. {recast_note}',
            )
        )

    blocks.append(
        StoryOutputBlock(
            sender_type="narrator",
            message_type="narration",
            speaker_name="Scene",
            role_id=None,
            character_bot_id=None,
            content=(
                f"Across the room in {story.title}, the atmosphere shifts sharply as "
                f"{lead.active_name if lead else 'the cast'} bends the unfolding scene to match their own instincts."
                + (
                    f" {second.active_name} catches the change immediately and moves to intercept."
                    if second and narrative_mode != "user_led_plot"
                    else ""
                )
            ),
        )
    )

    if second and narrative_mode == "split_scene":
        blocks.append(
            StoryOutputBlock(
                sender_type="character",
                message_type="speech",
                speaker_name=second.active_name,
                role_id=second.role.id,
                character_bot_id=second.bot.id if second.bot else None,
                content=f"Easy now, {lead.active_name if lead else user_name}. Let's hear what {user_name} has planned before we tear up the whole ballroom.",
            )
        )

    return blocks


async def generate_story_turn(
    story: Story,
    cast: list[ResolvedCastMember],
    user: User,
    persona: Optional[UserPersona],
    recent_messages: list[Message],
    user_message: str,
    narrative_mode: str,
    current_chapter_index: int = 0,
    rag_story_snippets: Optional[list[str]] = None,
    rag_character_snippets: Optional[list[str]] = None,
    rag_session_memories: Optional[list[str]] = None,
) -> tuple[list[StoryOutputBlock], str]:
    user_name = persona.name if persona else user.display_name
    system_prompt = build_story_system_prompt(
        story=story,
        cast=cast,
        user=user,
        persona=persona,
        narrative_mode=narrative_mode,
        current_chapter_index=current_chapter_index,
        rag_story_snippets=rag_story_snippets,
        rag_character_snippets=rag_character_snippets,
        rag_session_memories=rag_session_memories,
        include_opening_excerpt=len(recent_messages) < 4,
    )
    is_advance_cue = any(
        phrase in (user_message or "").lower()
        for phrase in ("watches quietly as the scene unfolds", "waits for the next event", "advance scene")
    )
    if is_advance_cue:
        system_prompt += (
            "\n\n## ADVANCE SCENE DIRECTIVE\n"
            "The user clicked Advance Scene. Review every event that ALREADY happened in the conversation history above "
            "and move strictly FORWARD to the NEXT unplayed plot beat (or transition cleanly into the aftermath / next chapter). "
            "Do NOT repeat, re-announce, or replay any earlier beat or drawing that already happened."
        )

    history = format_history_for_llm(recent_messages, limit=28)

    for attempt in range(2):
        call_history = history
        if attempt == 1:
            call_history = history + [
                {
                    "role": "user",
                    "content": (
                        "Continue the scene now with at least 1 spoken character line and 1 narration beat. "
                        "NEVER return an empty JSON array [] or blank output."
                    ),
                }
            ]
        raw, provider = await generate_raw_text(
            system_prompt=system_prompt,
            history=call_history,
            max_tokens=900,
            temperature=0.85 if attempt == 0 else 0.9,
        )
        if raw:
            blocks = _parse_story_blocks(raw, cast, narrative_mode)
            if blocks:
                return blocks, provider

    return _demo_story_blocks(story, cast, user_name, user_message, narrative_mode), "demo"


async def generate_story_opening(
    story: Story,
    cast: list[ResolvedCastMember],
    user: User,
    persona: Optional[UserPersona],
    narrative_mode: str,
) -> tuple[list[StoryOutputBlock], str]:
    user_name = persona.name if persona else user.display_name
    first_ch = story.chapters[0] if story.chapters else None
    ai_cast = [m for m in cast if not m.is_user_role]
    lead = ai_cast[0] if ai_cast else None

    # Build an immersive opening scene directly anchored in Chapter 1 + Active Cast
    recast_names = [f"{m.active_name} as {m.role.role_name}" for m in cast if m.is_recast]
    recast_summary = ", ".join(recast_names) if recast_names else "the author's original cast"

    prompt_trigger = (
        f"Begin Chapter 1 of '{story.title}' right now. "
        f"Active cast includes {recast_summary}. "
        f"Set the opening scene vividly and have 1-2 cast characters deliver their opening dialogue in-character, "
        f"inviting {user_name} directly into the moment."
    )
    system_prompt = build_story_system_prompt(
        story=story,
        cast=cast,
        user=user,
        persona=persona,
        narrative_mode=narrative_mode,
        current_chapter_index=0,
    )
    raw, provider = await generate_raw_text(
        system_prompt=system_prompt,
        history=[{"role": "user", "content": prompt_trigger}],
        max_tokens=750,
        temperature=0.85,
    )
    if raw:
        parsed_open = _parse_story_blocks(raw, cast, narrative_mode)
        if parsed_open:
            return parsed_open, provider

    # Clean deterministic fallback opening for Demo / Offline mode
    opening_narration = (
        first_ch.content_text[:360].strip()
        if first_ch and first_ch.content_text
        else (story.synopsis or f"The curtains rise on {story.title}.")
    )
    blocks: list[StoryOutputBlock] = [
        StoryOutputBlock(
            sender_type="narrator",
            message_type="narration",
            speaker_name="Scene",
            role_id=None,
            character_bot_id=None,
            content=opening_narration,
        )
    ]
    if lead:
        blocks.append(
            StoryOutputBlock(
                sender_type="character",
                message_type="speech" if narrative_mode != "classic_rp" else "classic_rp",
                speaker_name=lead.active_name,
                role_id=lead.role.id,
                character_bot_id=lead.bot.id if lead.bot else None,
                content=(
                    f"We're right on schedule, {user_name}—though something tells me tonight isn't going to follow anyone's script."
                ),
            )
        )
    return blocks, "demo"
