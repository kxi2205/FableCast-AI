"""Otome / Visual-Novel engine for Lunafable AI:
- Character Pronoun Detection (he/him, she/her, they/them fallback)
- 1-Click Trope Starters with rich dialogue + scene choices
- Live Affinity / Relationship Meter & Milestones
- Unlockable Character Lore Secrets
- Context-aware 3-option Visual-Novel Choice Suggestions (0ms, zero extra LLM cost)
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Optional

from app.models.character import CharacterBot
from app.models.chat import Message
from app.models.story import Story
from app.models.user import UserPersona
from app.services.llm_router import generate_raw_text


_TITLE_PREFIXES = ("duke ", "lord ", "lady ", "commander ", "professor ", "prof. ", "prince ", "princess ", "king ", "queen ", "sir ", "dr. ")


def short_character_name(raw_name: str) -> str:
    """Turn 'Vaelor, Starlight Kitsune' or 'Duke Cassian Veyron' into natural 'Vaelor' / 'Cassian' for narration."""
    name = (raw_name or "").strip()
    if not name:
        return "them"
    if "," in name:
        name = name.split(",", 1)[0].strip()
    low = name.lower()
    for pref in _TITLE_PREFIXES:
        if low.startswith(pref):
            name = name[len(pref):].strip()
            break
    parts = name.split()
    if len(parts) >= 2 and parts[0].lower() not in ("dan", "hu", "xiao"):
        return parts[0]
    return name


@dataclass(frozen=True)
class Pronouns:
    subj: str      # he / she / they
    obj: str       # him / her / them
    poss: str      # his / her / their
    refl: str      # himself / herself / themselves
    be: str        # is / is / are
    be_contr: str  # 's / 's / 're
    has: str       # has / has / have
    do: str        # does / does / do


MALE_PRONOUNS = Pronouns("he", "him", "his", "himself", "is", "'s", "has", "does")
FEMALE_PRONOUNS = Pronouns("she", "her", "her", "herself", "is", "'s", "has", "does")
NEUTRAL_PRONOUNS = Pronouns("they", "them", "their", "themselves", "are", "'re", "have", "do")

_MALE_TAGS = {"male-lead", "male", "boy", "man", "prince", "king", "duke", "boyfriend", "husband", "gentleman"}
_FEMALE_TAGS = {"female-lead", "female", "girl", "woman", "princess", "queen", "duchess", "girlfriend", "wife", "villainess"}
_MALE_WORDS_RE = re.compile(r"\b(he|him|his|himself|man|boy|male|prince|king|duke|lord|gentleman|brother|father|husband|boyfriend)\b", re.IGNORECASE)
_FEMALE_WORDS_RE = re.compile(r"\b(she|her|hers|herself|woman|girl|female|princess|queen|duchess|lady|sister|mother|wife|girlfriend|maiden)\b", re.IGNORECASE)


def detect_character_pronouns(
    bot: Optional[CharacterBot] = None,
    extra_text: str = "",
) -> Pronouns:
    """Detect he/him, she/her, or neutral they/them from character tags & lore."""
    male_score = 0
    female_score = 0

    if bot is not None:
        tags = {str(t).strip().lower() for t in (bot.tags or [])}
        if tags & _MALE_TAGS:
            male_score += 8
        if tags & _FEMALE_TAGS:
            female_score += 8

        lore_blob = " ".join(
            p for p in [
                bot.tagline or "",
                bot.short_description or "",
                bot.appearance or "",
                bot.personality_traits or "",
                bot.backstory or "",
                bot.scenario or "",
                bot.character_definition or "",
                bot.greeting or "",
            ]
            if p
        )
        male_score += len(_MALE_WORDS_RE.findall(lore_blob))
        female_score += len(_FEMALE_WORDS_RE.findall(lore_blob))

    if extra_text:
        male_score += len(_MALE_WORDS_RE.findall(extra_text))
        female_score += len(_FEMALE_WORDS_RE.findall(extra_text))

    if male_score > female_score:
        return MALE_PRONOUNS
    if female_score > male_score:
        return FEMALE_PRONOUNS
    return NEUTRAL_PRONOUNS


def apply_pronouns(template: str, p: Pronouns) -> str:
    return (
        template.replace("{subj}", p.subj)
        .replace("{Subj}", p.subj.capitalize())
        .replace("{obj}", p.obj)
        .replace("{poss}", p.poss)
        .replace("{Poss}", p.poss.capitalize())
        .replace("{refl}", p.refl)
        .replace("{be}", p.be)
        .replace("{be_contr}", p.be_contr)
        .replace("{has}", p.has)
        .replace("{do}", p.do)
    )


@dataclass(frozen=True)
class TropeStarter:
    id: str
    title: str
    short_title: str
    badge: str
    tagline: str
    scene_narration: str
    opening_line: str
    # Each entry is (short_button_label, rich_dialogue_and_scene_message)
    starter_choices: tuple[tuple[str, str], tuple[str, str], tuple[str, str]]


TROPE_STARTERS: list[TropeStarter] = [
    TropeStarter(
        id="villainess",
        title="Woke Up as the Villainess",
        short_title="Villainess",
        badge="Otome Isekai",
        tagline="You open your eyes right before the royal banquet — and the lead is already at your door.",
        scene_narration=(
            "Candles flicker across a gilded bedroom you only recognize from the novel you fell asleep reading. "
            "In ten minutes, the royal engagement banquet begins — the exact scene where the villainess is ruined. "
            "A sharp knock echoes at the door, and {{char}} steps inside before you can answer."
        ),
        opening_line=(
            "Still hiding behind velvet curtains, {{user}}? The entire court is waiting downstairs. "
            "Tell me — are you going to play the villain tonight, or surprise me for once?"
        ),
        starter_choices=(
            (
                "Meet {poss} gaze & rewrite the script",
                '"Hiding? Hardly. I was just deciding how to ruin everyone\'s carefully rehearsed expectations tonight."\n\n'
                "{{user}} steps away from the velvet curtains and meets {{char}}'s gaze without flinching, smoothing down the banquet attire before walking right up to {obj}. "
                "Whatever tragic villainess arc the court thinks is coming next, {{user}} has zero intention of playing along.\n\n"
                '"Let\'s go downstairs, {{char}}. Try to keep up — you might actually be surprised tonight."',
            ),
            (
                "Ask why {subj} came to warn you",
                '"Wait a second — why are you even up here instead of waiting downstairs by the heroine\'s side?"\n\n'
                "{{user}} tilts a head suspiciously, studying {{char}}'s face in the warm candlelight while keeping a deliberate step between them. "
                "In the original story, {subj} never once came to this room before the banquet.\n\n"
                '"Don\'t tell me you actually came all this way just to warn me."',
            ),
            (
                "Propose a secret deal before the banquet",
                '"Before we walk into that viper\'s nest downstairs, how about we strike a little deal?"\n\n'
                "{{user}} smirks faintly and steps closer to {{char}}, lowering a voice so no eavesdropping servant outside the hall can catch a single word.\n\n"
                '"Back me up tonight when the court turns on me, and I\'ll give you something far more useful than a petty noble scandal. Interested?"',
            ),
        ),
    ),
    TropeStarter(
        id="midnight_shrine",
        title="Midnight Shrine Encounter",
        short_title="Midnight Shrine",
        badge="Fantasy",
        tagline="Moonlight spills over the torii gates as a sharp-tongued guardian watches from the rooftop.",
        scene_narration=(
            "Silver moonlight pools across the mossy steps of the mountain shrine. "
            "Paper talismans rustle in the night breeze as you arrive with your lantern. "
            "High on the curved rooftop, {{char}} leans back lazily, looking down at you with half-lidded eyes."
        ),
        opening_line=(
            "So you're the new caretaker they sent up the mountain? "
            "Hmph. Don't expect me to go easy on you, {{user}} — if you can't keep up by dawn, you're on your own."
        ),
        starter_choices=(
            (
                "Grin up & challenge {poss} attitude",
                '"Big talk for someone lounging lazily on the roof while I\'m the one hauling a lantern up three hundred mountain steps."\n\n'
                "{{user}} plants a hand on a hip and grins straight up at {{char}} under the silver moonlight, completely unfazed by {poss} sharp, dismissive tone.\n\n"
                '"Come down here and show me what \'keeping up\' actually looks like — unless you\'re all talk."',
            ),
            (
                "Ask what {subj}{be_contr} guarding up there",
                '"And who exactly put you in charge of judging the shrine\'s new caretaker at midnight?"\n\n'
                "{{user}} lifts the lantern higher, letting the warm golden glow spill up across the carved eaves toward {{char}}'s perch.\n\n"
                '"Are you actually guarding something sacred up there, or are you just that bored?"',
            ),
            (
                "Ignore {poss} teasing & tend the shrine",
                '"Noted. Feel free to sit up there and supervise like royalty, then."\n\n'
                "{{user}} sets the lantern neatly on the mossy stone steps and calmly begins straightening the wind-scattered talismans, pointedly pretending not to feel {{char}}'s eyes tracking every move.\n\n"
                '"Though if you\'re planning to lecture me all night, you might as well make yourself useful."',
            ),
        ),
    ),
    TropeStarter(
        id="enemies_to_lovers",
        title="Enemies to Lovers",
        short_title="Enemies to Lovers",
        badge="Slow Burn",
        tagline="A sudden storm forces you and your sharpest rival to share shelter until sunrise.",
        scene_narration=(
            "Rain hammers against the broken stone archway of the ruined watchtower. "
            "Both your factions called a ceasefire for the night, leaving you trapped beside the one person "
            "who has outmaneuvered you at every turn. {{char}} tosses a dry cloak across the fire toward you."
        ),
        opening_line=(
            "Put it on before you catch a fever, {{user}}. "
            "If anyone is going to defeat you, it's going to be me — not a thunderstorm."
        ),
        starter_choices=(
            (
                "Catch the cloak & tease {obj}",
                '"Careful, {{char}} — if you keep acting this thoughtful, people might start thinking my worst rival has gone soft on me."\n\n'
                "{{user}} catches the dry cloak cleanly and pulls it over soaked shoulders, shooting {{char}} an amused sidelong glance across the crackling firelight as rain lashes the stone archway behind them.\n\n"
                '"Relax, I won\'t tell your faction. Probably."',
            ),
            (
                "Ask why {subj} really chose this truce",
                '"You could\'ve left me out in the storm and made your job a whole lot easier tonight."\n\n'
                "{{user}} moves closer to the fire, holding chilled hands near the embers while keeping eyes fixed steadily on {{char}} as thunder rumbles overhead. "
                "After everything between their two sides, a sudden ceasefire feels far too deliberate.\n\n"
                '"Drop the sharp act for one second — why did you really call a truce?"',
            ),
            (
                "Fire back a sharp retort",
                '"Bold of you to assume you\'re the one who\'ll be standing at the end of our next fight."\n\n'
                "{{user}} drapes the cloak over one shoulder without letting a guard drop for a second, resting a hand casually near a blade while meeting {{char}}'s eyes with an unbothered smirk.\n\n"
                '"Still... I\'ll take the dry cloak. Wouldn\'t want to beat you with a fever."',
            ),
        ),
    ),
    TropeStarter(
        id="secret_bodyguard",
        title="Secret Bodyguard",
        short_title="Bodyguard",
        badge="Protective",
        tagline="Rain lashes the penthouse glass as your assigned protector locks the door behind you.",
        scene_narration=(
            "City lights blur through rain-streaked floor-to-ceiling windows. "
            "After a close call at the gala, {{char}} escorted you straight back to the private suite, "
            "checking every corner with quiet precision before turning back to face you."
        ),
        opening_line=(
            "You're safe inside, {{user}}, and I'm not leaving this room until morning. "
            "Next time you slip past my perimeter, at least tell me where you're running."
        ),
        starter_choices=(
            (
                "Ask if it's just duty — or personal",
                '"You looked terrified back there. Tell me honestly — is that just your job talking, or something else?"\n\n'
                "{{user}} takes a slow step toward {{char}}, the city rain flickering across the glass behind them.",
            ),
            (
                "Apologize softly & invite {obj} to rest",
                '"...I\'m sorry for scaring you. I didn\'t think anyone followed me."\n\n'
                "{{user}} exhales quietly and gestures toward the sofa beside the window, looking up at {{char}} with genuine warmth.\n\n"
                '"Sit down for a minute. You\'ve been on edge all night."',
            ),
            (
                "Test how strict {poss} rules really are",
                '"You can\'t lock me in a tower forever, you know."\n\n'
                "{{user}} crosses arms with a stubborn little smirk, stepping closer to test whether {{char}} will actually block the door.",
            ),
        ),
    ),
    TropeStarter(
        id="fake_dating",
        title="Fake Dating at the Gala",
        short_title="Fake Dating",
        badge="Romance",
        tagline="Ten minutes of pretending to be together — until neither of you wants to stop.",
        scene_narration=(
            "Chandeliers shimmer above the grand ballroom as whispers ripple through the crowd. "
            "Before you can slip toward the balcony, {{char}} glides smoothly to your side, "
            "resting a warm hand at your waist and leaning close to your ear."
        ),
        opening_line=(
            "Don't look now, {{user}}, but half the room is watching us. "
            "Pretend you're madly in love with me for ten minutes, and I'll owe you any favor you name."
        ),
        starter_choices=(
            (
                "Play along & lean in to make {obj} blush",
                '"Oh, darling — you\'re going to regret making that offer so casually."\n\n'
                "{{user}} slips a hand smoothly onto {{char}}'s arm and leans in just a fraction closer than necessary, flashing a dazzling smile for the watching crowd.",
            ),
            (
                "Whisper back about the favor",
                '"Any favor? Be careful — I have a very good memory."\n\n'
                "{{user}} keeps a poised smile for the ballroom while murmuring softly beside {{char}}'s ear, playing the devoted partner effortlessly.",
            ),
            (
                "Make {obj} earn your cooperation first",
                '"Ten minutes is a long time to act impressed by you."\n\n'
                "{{user}} raises a playful eyebrow without pulling away from {{char}}'s hand.\n\n"
                '"Start convincing me, then — what\'s our cover story?"',
            ),
        ),
    ),
    TropeStarter(
        id="rainy_classroom",
        title="Rainy Classroom After School",
        short_title="Rainy Classroom",
        badge="Anime Slice",
        tagline="Thunder rolls outside the empty classroom — and a dry blazer lands over your shoulders.",
        scene_narration=(
            "Late afternoon storm clouds turn the empty classroom windows deep twilight blue. "
            "Rain drums against the glass as you realize you forgot your umbrella. "
            "Without a word, {{char}} walks past your desk and drapes {poss} dry blazer over your shoulders."
        ),
        opening_line=(
            "Don't read too much into it, {{user}}. I just didn't feel like listening to you sneeze all week. "
            "...Come on, we can share my umbrella to the station."
        ),
        starter_choices=(
            (
                "Tease {obj} for being secretly soft",
                '"Uh-huh, totally not because you waited for me until the rain started, right?"\n\n'
                "{{user}} pulls {{char}}'s warm blazer closer around shoulders and stands up with a knowing smile.\n\n"
                '"Lead the way, then."',
            ),
            (
                "Thank {obj} warmly & walk together",
                '"...Thanks. Really. I thought I was going to be stuck here all evening."\n\n'
                "{{user}} grabs a bag and steps quietly beside {{char}} toward the doorway, glancing over with a soft smile as the rain pours outside.",
            ),
            (
                "Dare {obj} to admit {subj} waited for you",
                '"You know, you\'re terrible at pretending you don\'t care."\n\n'
                "{{user}} holds the edge of {{char}}'s blazer and meets {poss} eyes playfully, waiting to see if {subj} will actually look away.",
            ),
        ),
    ),
]

TROPE_MAP: dict[str, TropeStarter] = {t.id: t for t in TROPE_STARTERS}


def get_trope(trope_id: Optional[str]) -> Optional[TropeStarter]:
    if not trope_id:
        return None
    return TROPE_MAP.get(trope_id.strip().lower())


def normalize_choices(raw_choices: Any) -> list[dict[str, str]]:
    """Backwards-compatible normalizer: supports both legacy string choices and {label, message} objects."""
    out: list[dict[str, str]] = []
    if not isinstance(raw_choices, list):
        return out
    for item in raw_choices[:3]:
        if isinstance(item, dict):
            label = str(item.get("label") or "").strip()
            msg = str(item.get("message") or label).strip()
            if label and msg:
                out.append({"label": label, "message": msg})
        elif isinstance(item, str) and item.strip():
            s = item.strip()
            out.append({"label": s, "message": s})
    return out


def get_affinity_meta(score: int) -> tuple[str, int]:
    """Return (stage_label, next_milestone) for an affinity score (-50..100)."""
    s = max(-50, min(100, int(score)))
    if s < 0:
        return "Rival", 0
    if s < 25:
        return "Stranger", 25
    if s < 50:
        return "Intriguing", 50
    if s < 75:
        return "Close", 75
    if s < 90:
        return "Devoted", 90
    return "Soulbound", 100


def affinity_prompt_directive(score: int) -> str:
    stage, _ = get_affinity_meta(score)
    directives = {
        "Rival": "Current bond: RIVAL. Be sharp, guarded, and competitive with {{user}}, with tense chemistry.",
        "Stranger": "Current bond: STRANGER. Stay intriguing and true to your default guard; let {{user}} earn your trust.",
        "Intriguing": "Current bond: INTRIGUING. Show subtle curiosity, banter, and faint warmth beneath your usual composure.",
        "Close": "Current bond: CLOSE. Drop part of your guard, show genuine care, and share personal moments more openly.",
        "Devoted": "Current bond: DEVOTED. Show deep emotional loyalty, protective warmth, and unmistakable affection.",
        "Soulbound": "Current bond: SOULBOUND. Express complete trust, profound emotional intimacy, and unwavering devotion.",
    }
    return directives.get(stage, directives["Stranger"])


_WARM_RE = re.compile(
    r"\b(smile|smiling|softly|gently|thank|trust|protect|care|stay|help|laugh|tease|teasing|warm|safe|sorry|forgive|understand|listen|honest|promise|respect|admire|remember|quietly)\b",
    re.IGNORECASE,
)
_LOVEBOMB_RE = re.compile(
    r"\b(i love you|love you|marry me|kiss me|be mine|obsessed with you|soulmate|kiss|make out|bedroom)\b",
    re.IGNORECASE,
)
_COLD_RE = re.compile(
    r"\b(hate|idiot|stupid|shut up|leave me alone|betray|kill|attack|punch|slap|disgusting|ugly|boring|go away|never trust|liar|pathetic|useless|enemy|annoying|loser)\b",
    re.IGNORECASE,
)
_GUARDED_TRAITS_RE = re.compile(
    r"\b(cold|stoic|guarded|blunt|cynical|brooding|ruthless|rational|haunted|aloof|sarcastic|rival|skeptical|suspicious)\b",
    re.IGNORECASE,
)


def compute_affinity_delta(
    user_message: str,
    assistant_text: str,
    *,
    current_score: int = 10,
    bot: Optional[CharacterBot] = None,
    previous_user_message: str = "",
) -> int:
    """Realistic slow-burn affinity scoring:
    - Zero free points for low-effort or repeated replies
    - Premature love-bombing when still a Stranger loses trust (-2 to -3)
    - Guarded/cold characters require thoughtful, genuine conversation (+1 to +2 max)
    - Trust is slow to earn (+0..+3 max) and faster to lose (-2..-6)
    """
    u = (user_message or "").strip()
    a = (assistant_text or "").strip()
    u_low = u.lower()

    # 1. Hostility / insults / betrayal break trust quickly
    cold_hits = len(_COLD_RE.findall(u))
    warm_hits = len(_WARM_RE.findall(u))
    if cold_hits > 0 and cold_hits >= warm_hits:
        return -min(6, 2 + cold_hits)

    # 2. Low-effort messages ("hi", "ok", "lol") or repeated spam earn 0 trust
    if len(u) < 20:
        return 0
    if previous_user_message and u_low == previous_user_message.strip().lower():
        return 0

    # 3. Real humans find instant love-bombing suspicious when they barely know you
    lovebomb_hits = len(_LOVEBOMB_RE.findall(u))
    if lovebomb_hits > 0 and current_score < 30:
        return -2 if lovebomb_hits == 1 else -3

    # Check if this character has a guarded / cold / slow-burn personality
    is_guarded = False
    if bot is not None:
        trait_blob = f"{bot.personality_traits or ''} {bot.short_description or ''} {bot.tagline or ''}"
        is_guarded = bool(_GUARDED_TRAITS_RE.search(trait_blob))

    # 4. Earned trust: requires genuine engagement, nuance, or emotional resonance
    has_question = "?" in u
    bot_warm_hits = len(_WARM_RE.findall(a))
    depth_points = 0

    if len(u) >= 45:
        depth_points += 1
    if len(u) >= 110:
        depth_points += 1
    if warm_hits >= 2:
        depth_points += 1
    elif warm_hits == 1 and (has_question or bot_warm_hits >= 1):
        depth_points += 1
    if lovebomb_hits > 0 and current_score >= 50:
        depth_points += 1

    # Guarded characters resist easy flattery early on
    if is_guarded and current_score < 40:
        if depth_points <= 1:
            return 0
        delta = 1 if depth_points <= 3 else 2
    else:
        if depth_points == 0:
            return 0
        if depth_points == 1:
            delta = 1
        elif depth_points <= 3:
            delta = 2
        else:
            delta = 3

    # Diminishing returns at high bond stages so Soulbound (90+) truly feels earned
    if current_score >= 80:
        delta = min(delta, 1)
    elif current_score >= 55:
        delta = min(delta, 2)

    return max(-6, min(3, delta))


def build_character_secrets(
    bot: Optional[CharacterBot],
    affinity_score: int,
    *,
    stored_secrets: Optional[dict] = None,
    story: Optional[Story] = None,
) -> list[dict]:
    """Return 3 milestone-gated secrets tailored to the live story or individual chat (never public wiki bios)."""
    if bot is None and story is None:
        return []

    saved = stored_secrets if isinstance(stored_secrets, dict) else {}
    is_story = story is not None
    name = short_character_name(bot.name) if bot is not None else (story.title if story else "Your Lead")
    p = detect_character_pronouns(bot)

    if is_story and story is not None:
        milestones = [
            (
                1,
                25,
                "Unspoken Tension",
                f"Hidden within '{story.title}', your latest choice quietly shifted how the cast views you — someone in the room is already recalculating their next move around you.",
            ),
            (
                2,
                55,
                "Behind the Plot",
                f"Beneath the surface of '{story.title}', a key character is hiding a personal motive tied directly to your presence in this chapter.",
            ),
            (
                3,
                85,
                "The True Confession",
                f"By now, the storyline has bent irreversibly around your bond — what started as a role in '{story.title}' has become something they refuse to lose.",
            ),
        ]
    else:
        milestones = [
            (
                1,
                25,
                "First Crack in the Armor",
                apply_pronouns(
                    f"Despite {name}'s composed front, {{subj}} caught {{refl}} paying far closer attention to you than {{subj}} ever intended to admit.",
                    p,
                ),
            ),
            (
                2,
                55,
                apply_pronouns("What {Subj} Won't Say Out Loud", p),
                apply_pronouns(
                    f"{name} keeps {{poss}} guard up around almost everyone — yet your recent conversation quietly lingered in {{poss}} mind long after the words were spoken.",
                    p,
                ),
            ),
            (
                3,
                85,
                "Innermost Confession",
                apply_pronouns(
                    f"More than anything, {name} has begun to dread the thought of this story ending — and would quietly rewrite {{poss}} own rules just to keep you close.",
                    p,
                ),
            ),
        ]

    out: list[dict] = []
    for level, req, title, fallback_text in milestones:
        unlocked = affinity_score >= req
        custom_text = str(saved.get(str(level)) or "").strip()
        if unlocked:
            content = custom_text or fallback_text
        else:
            content = (
                f"Reach {req} Bond in this story to uncover a hidden plot secret."
                if is_story
                else f"Reach {req} Bond to unlock a secret {name} is hiding from you."
            )
        out.append(
            {
                "level": level,
                "required_affinity": req,
                "title": title,
                "unlocked": unlocked,
                "content": content,
            }
        )
    return out


async def generate_unlocked_secret(
    *,
    level: int,
    bot: Optional[CharacterBot],
    story: Optional[Story],
    persona: Optional[UserPersona],
    user_name: str,
    recent_messages: list[Message],
    current_chapter_index: int = 0,
) -> Optional[str]:
    """Use the AI (only on milestone unlock: 25/55/85) to craft a genuine secret from the live chat or story."""
    recent_lines = []
    for m in recent_messages[-8:]:
        who = m.speaker_name or m.sender_type
        recent_lines.append(f"{who}: {m.content[:240]}")
    transcript = "\n".join(recent_lines)

    depth_label = {
        1: "a subtle, intriguing first secret or unguarded inner thought",
        2: "a deeper hidden motive, vulnerability, or secret confession",
        3: "an intense, heartfelt innermost secret or devotion confession",
    }.get(level, "a hidden secret")

    if story is not None:
        chapters = sorted(story.chapters or [], key=lambda c: c.chapter_number)
        ch_title = ""
        if chapters:
            idx = min(max(0, current_chapter_index), len(chapters) - 1)
            ch_title = f"Chapter {chapters[idx].chapter_number}: {chapters[idx].title}"
        sys_prompt = (
            "You are the narrative secret-keeper for Lunafable AI, an interactive otome & story platform. "
            f"Write {depth_label} (2-3 vivid sentences, max 55 words) grounded STRICTLY in the story being played and what just happened with {user_name}. "
            "Reveal a hidden behind-the-scenes motive, unspoken feeling from a cast member, or story twist connected to this exact moment. "
            "Do NOT repeat public synopsis lines or generic wiki facts. Output plain prose only (no quotes, no bullet points, no markdown headings)."
        )
        user_ctx = (
            f"Story: {story.title} ({story.genre})\n"
            f"Current Chapter: {ch_title}\n"
            f"Synopsis: {(story.synopsis or '')[:300]}\n"
            f"Player ({user_name}) Persona: {(persona.description if persona and persona.description else 'Not specified')[:260]}\n"
            f"Recent Scene:\n{transcript}"
        )
    elif bot is not None:
        sys_prompt = (
            "You are the inner-thought secret-keeper for Lunafable AI, an interactive otome & character roleplay platform. "
            f"Write {depth_label} (2-3 vivid sentences, max 55 words) about what {bot.name} is secretly thinking or hiding regarding {user_name} RIGHT NOW. "
            "Base it on the character's personality, the user's persona/description, and what actually happened in their recent chat. "
            "NEVER recite public franchise/wiki bio facts or generic background lore — reveal a personal, intimate secret born from this specific conversation. "
            "Output plain prose only (no quotes, no bullet points, no markdown)."
        )
        user_ctx = (
            f"Character: {bot.name}\n"
            f"Personality: {(bot.personality_traits or bot.short_description or '')[:300]}\n"
            f"User ({user_name}) Description/Persona: {(persona.description if persona and persona.description else 'Not specified')[:300]}\n"
            f"Recent Chat:\n{transcript}"
        )
    else:
        return None

    try:
        raw, provider = await generate_raw_text(
            system_prompt=sys_prompt,
            history=[{"role": "user", "content": user_ctx}],
            max_tokens=150,
            temperature=0.85,
        )
        if provider == "demo" or not raw:
            return None
        cleaned = re.sub(r"\s+", " ", raw).strip().strip('"').strip("'")
        return cleaned[:320] if len(cleaned) >= 20 else None
    except Exception:
        return None


def generate_turn_choices(
    *,
    speaker_name: str,
    assistant_text: str,
    affinity_score: int = 15,
    is_story: bool = False,
    bot: Optional[CharacterBot] = None,
    user_name: str = "You",
) -> list[dict[str, str]]:
    """Build 3 crisp Visual-Novel choice buttons, each expanding into a rich dialogue + scene message."""
    p = detect_character_pronouns(bot, extra_text=assistant_text)
    text = (assistant_text or "").lower()
    raw_sp = (speaker_name or "").strip()
    has_real_name = bool(raw_sp and raw_sp.lower() not in ("scene", "narrator", "them", "him", "her"))
    target = short_character_name(raw_sp) if has_real_name else p.obj
    voc = f", {target}" if has_real_name else ""
    poss_target = f"{target}'s" if has_real_name else p.poss
    actor = user_name.strip() if user_name and user_name.strip() else "You"
    is_question = "?" in assistant_text
    has_offer = any(w in text for w in ("hand", "come", "follow", "join", "take", "offer", "deal", "promise", "stay"))
    has_tension = any(w in text for w in ("blade", "danger", "warning", "enemy", "secret", "shadow", "trap", "lie", "hide"))
    is_close = affinity_score >= 50

    def _opt(label: str, message: str) -> dict[str, str]:
        return {
            "label": apply_pronouns(label, p),
            "message": apply_pronouns(message, p),
        }

    if is_story:
        o1 = (
            _opt(
                f"Confront {target} directly",
                f'"Enough games{voc}. Say what you actually mean."\n\n'
                f"{actor} steps forward into the open, refusing to blink as tension tightens across the room.",
            )
            if has_tension
            else _opt(
                f"Play along with {target}",
                f'"Alright{voc} — let\'s see where this leads."\n\n'
                f"{actor} flashes a composed smile and moves right along with {target}, quietly watching everyone else's reactions.",
            )
        )
        o2 = (
            _opt(
                f"Ask what {target if has_real_name else p.subj} {p.be if not has_real_name else 'is'} hiding",
                f'"You\'re leaving something out{voc}. What aren\'t you telling me?"\n\n'
                f"{actor} narrows eyes slightly, studying {poss_target} face for the slightest slip.",
            )
            if is_question or has_tension
            else _opt(
                "Scan the scene for a clue",
                f"{actor} pauses for a beat, letting eyes sweep quietly across the room for anything out of place before turning back to {target}.\n\n"
                '"Wait — did you notice that just now?"',
            )
        )
        o3 = (
            _opt(
                f"Take {poss_target} hand & move",
                f'"Fine — I\'m trusting you on this."\n\n'
                f"{actor} reaches out and takes {poss_target} hand without hesitating, stepping forward into the next turn of the story.",
            )
            if has_offer or is_close
            else _opt(
                "Keep your guard up",
                f'"Slow down. I\'m not walking into this blind."\n\n'
                f"{actor} holds ground calmly, watching {target} closely to see how {{subj}} reacts.",
            )
        )
        return [o1, o2, o3]

    # 1-on-1 Otome / Character Chat choices — varied lengths & rhythms, rotating across turns
    seed = (len(assistant_text) + affinity_score) % 3

    if has_offer:
        pool1 = [
            (
                f"Accept {target}'s offer & step closer",
                f'"Alright... you\'ve got yourself a deal. Just don\'t expect me to go easy on you if you regret it later."\n\n'
                f"{actor} steps closer to {target}, closing the quiet space between them with a faint, lingering smile. "
                f"For a brief second, the tension in the room softens into something far more dangerous than a truce.\n\n"
                f'"So — what\'s our first move?"',
            ),
            (
                f"Take {target}'s hand & play along",
                f'"Fine. If you\'re really offering, I\'d be a fool to turn you down."\n\n'
                f"{actor} reaches out smoothly without breaking eye contact, watching {target}'s expression closely to see if {{subj}} expected that answer.",
            ),
            (
                f"Agree — on one condition",
                f'"I\'ll accept... on one condition. No more half-truths, {target}. If we\'re doing this, I want to know what you\'re actually thinking."\n\n'
                f"{actor} tilts a head and takes a deliberate half-step forward, holding {{poss}} gaze steadily until the silence answers first.",
            ),
        ]
        o1 = _opt(*pool1[seed])
    elif is_close:
        pool1 = [
            (
                f"Lean in & tease {target} softly",
                f'"You know, you\'re surprisingly easy to read when you look at me like that. Were you always this bad at hiding it, or is it just around me?"\n\n'
                f"{actor} leans in just close enough to catch the faint shift in {target}'s composure, a warm, teasing smile curving at the corner of the mouth.",
            ),
            (
                f"Close the distance & soften the mood",
                f'"Hey... breathe for a second. You don\'t have to carry all of this by yourself anymore."\n\n'
                f"{actor} steps into {target}'s space and gently brushes a hand against {{poss}} sleeve, voice dropping into something quiet and unmistakably sincere.\n\n"
                f'"Stay here with me a little longer."',
            ),
            (
                f"Hold {{poss}} gaze with a quiet smile",
                f'"Say that again — and this time, actually look at me while you say it."\n\n'
                f"{actor} doesn't back away an inch, letting the warmth between them linger while waiting to see how {target} responds.",
            ),
        ]
        o1 = _opt(*pool1[seed])
    else:
        pool1 = [
            (
                f"Hold {{poss}} gaze & call {{poss}} bluff",
                f'"Oh, please — you\'re trying way too hard to sound unbothered right now."\n\n'
                f"{actor} holds {target}'s gaze without flinching, folding arms loosely as an amused smirk breaks the quiet between them. "
                f"Whatever wall {target} was trying to keep up, {actor} has no intention of stepping around it politely.\n\n"
                f'"Go on, then. Tell me what you\'re actually hoping I\'ll do."',
            ),
            (
                f"Match {{poss}} sarcasm playfully",
                f'"Bold of you to assume you\'ve already got me figured out, {target}."\n\n'
                f"{actor} raises an eyebrow and takes an unhurried step closer, clearly enjoying the flicker of surprise behind {{poss}} composed expression.",
            ),
            (
                f"Surprise {target} with a sudden smile",
                f'"Honestly? I was expecting a much colder lecture than that. Are you losing your edge, or are you actually enjoying this?"\n\n'
                f"{actor} laughs softly under a breath and leans casually against the nearest edge, watching {target} with bright, unguarded curiosity.",
            ),
        ]
        o1 = _opt(*pool1[seed])

    if is_question:
        pool2 = [
            (
                "Answer honestly & flip the question",
                f'"If you really want the honest answer? I\'m making half of this up as I go — and somehow it\'s still working."\n\n'
                f"{actor} lets out a quiet, candid breath and looks straight back at {target}, dropping the usual act for a heartbeat.\n\n"
                f'"Your turn, {target}. Why are you watching me so closely?"',
            ),
            (
                f"Dodge the question & tease {target}",
                f'"Wouldn\'t you like to know? Where\'s the fun if I hand you every answer on a silver platter?"\n\n'
                f"{actor} flashes a knowing glance over a shoulder, deliberately leaving just enough mystery hanging in the air to pull {target} in.",
            ),
            (
                "Give a quiet, heartfelt reply",
                f'"...Because for once, I didn\'t want to run away from what happens next."\n\n'
                f"The words come out softer than {actor} meant them to. Silence settles around them as {actor} waits to see whether {target} will mock it — or meet it halfway.",
            ),
        ]
        o2 = _opt(*pool2[(seed + 1) % 3])
    elif has_tension:
        pool2 = [
            (
                f"Ask what {{subj}}{{be_contr}} protecting",
                f'"You don\'t guard yourself like that for no reason, {target}. Every time we get close to the truth, you put that wall right back up."\n\n'
                f"{actor} softens the tone and takes a quiet step closer, close enough to read the slightest flicker in {target}'s eyes before {{subj}} can hide it.\n\n"
                f'"What are you really trying to protect?"',
            ),
            (
                f"Press {target} for the real story",
                f'"Stop talking in riddles and just tell me. Whatever is coming, I\'d rather face it with my eyes open."\n\n'
                f"{actor} holds ground steadily, refusing to let {target} deflect the moment with another careful half-truth.",
            ),
            (
                "Lower your voice & read between the lines",
                f'"Wait... you\'re not warning me off because you think I\'ll fail. You\'re worried about what happens if I don\'t."\n\n'
                f"{actor} watches {target}'s reaction closely, letting the quiet realization hang between them.",
            ),
        ]
        o2 = _opt(*pool2[(seed + 1) % 3])
    else:
        pool2 = [
            (
                f"Ask what's really on {{poss}} mind",
                f'"You\'ve had that look in your eyes for the last five minutes — like you\'re calculating ten steps ahead and still not sure about one of them."\n\n'
                f"{actor} tilts a head curiously, stepping a fraction closer to {target}.\n\n"
                f'"Drop the rehearsed answer for once. What are you actually thinking?"',
            ),
            (
                f"Invite {target} to open up a little",
                f'"You always make everything sound so effortless, {target}. Tell me something real — what do you actually want out of tonight?"\n\n'
                f"{actor} studies {{obj}} quietly, giving {target} space to answer without any of the usual pressure.",
            ),
            (
                f"Catch a subtle detail about {target}",
                f'"Hold on — don\'t look away yet. You just hesitated."\n\n'
                f"{actor} notices the tiny shift in {target}'s posture and smiles faintly, curiosity winning out over caution.",
            ),
        ]
        o2 = _opt(*pool2[(seed + 1) % 3])

    if has_tension:
        pool3 = [
            (
                "Stand your ground & push back",
                f'"Don\'t try to intimidate me, {target}. You should know by now that backing down isn\'t really my style."\n\n'
                f"{actor} stands firm without giving up an inch of ground, chin lifted and eyes locked steadily onto {{obj}} as the air crackles between them.",
            ),
            (
                f"Turn the tables on {target}",
                f'"Interesting theory. Too bad you forgot one small detail — I\'m not the one cornered here."\n\n'
                f"{actor} steps right past {target}'s warning with calm defiance, watching to see whether {{subj}} will actually try to stop it.",
            ),
            (
                "Call a tense truce for now",
                f'"Look — we can keep trading threats all night, or we can actually get through this alive first. Your choice."\n\n'
                f"{actor} exhales slowly and lowers a guard just a fraction, keeping sharp eyes on {target}.",
            ),
        ]
        o3 = _opt(*pool3[(seed + 2) % 3])
    elif is_close:
        pool3 = [
            (
                f"Brush past {target} to see if {{subj}} stops you",
                f'"Well, if you\'re really going to pretend you have nothing else to say, I guess I\'ll head out before I overstay my welcome."\n\n'
                f"{actor} turns smoothly and brushes just past {target}'s shoulder with a faint, knowing half-smile — clearly testing whether {{subj}} will reach out and catch a wrist.",
            ),
            (
                f"Whisper a daring challenge",
                f'"Keep staring at me like that and I might start thinking you actually missed me."\n\n'
                f"{actor} murmurs it just loud enough for {target} to hear, then takes a playful step back before {{subj}} can recover.",
            ),
            (
                "Pretend to leave — then look back",
                f"{actor} takes two slow steps toward the doorway, pauses with a hand on the frame, and glances back over a shoulder at {target}.\n\n"
                f'"...Are you coming, or are you really going to let me walk away?"',
            ),
        ]
        o3 = _opt(*pool3[(seed + 2) % 3])
    else:
        pool3 = [
            (
                f"Act unbothered & test {{poss}} reaction",
                f'"Suit yourself, {target}. I wasn\'t asking for your permission — or your approval — anyway."\n\n'
                f"{actor} turns half-away with an unbothered shrug, pretending to lose interest while glancing back just enough to catch {target}'s reaction.",
            ),
            (
                "Change the pace & take the lead",
                f'"Tch — fine, if you\'re just going to stand there analyzing me, I\'m moving on without you."\n\n'
                f"{actor} brushes past {target} with sudden determination, heading straight toward the next doorway — though not quite fast enough to leave {{obj}} behind.\n\n"
                f'"Well? Coming or not?"',
            ),
            (
                f"Keep a cool distance & watch {target}",
                f'"Noted. Let\'s see how long that confidence lasts once things actually get interesting."\n\n'
                f"{actor} leans back calmly with a composed half-smile, letting {target} make the next move.",
            ),
        ]
        o3 = _opt(*pool3[(seed + 2) % 3])

    if p is NEUTRAL_PRONOUNS:
        o3["label"] = o3["label"].replace("they stops you", "they stop you")

    return [o1, o2, o3]
