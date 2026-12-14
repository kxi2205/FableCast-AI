"""Otome / Visual-Novel engine for Lunafable AI:
- Character Pronoun Detection (he/him, she/her, they/them fallback)
- 1-Click Trope Starters
- Live Affinity / Relationship Meter & Milestones
- Unlockable Character Lore Secrets
- Context-aware 3-option Visual-Novel Choice Suggestions (0ms, zero extra LLM cost)
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Optional

from app.models.character import CharacterBot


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
    starter_choices: tuple[str, str, str]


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
            "Meet {poss} gaze calmly and rewrite the script on the spot",
            "Ask why {subj} came to warn you instead of the heroine",
            "Smirk and invite {obj} to strike a secret deal before the banquet",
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
            "Call up to {obj} and challenge {poss} attitude with a grin",
            "Raise your lantern higher and ask what {subj}{be_contr} guarding up there",
            "Ignore the teasing and calmly begin tending the shrine",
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
            "Catch the cloak and tease {obj} for secretly caring",
            "Sit closer to the fire and ask why {subj} really chose this truce",
            "Toss a sharp retort back while keeping one hand near your blade",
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
            "Step closer and ask if this is just duty — or something personal",
            "Apologize softly and invite {obj} to sit and rest for a moment",
            "Insist you can handle yourself and test how strict {poss} rules are",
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
            "Play along effortlessly and lean in even closer to make {obj} blush",
            "Whisper back asking what kind of favor is on the table",
            "Raise an eyebrow and make {obj} earn your cooperation first",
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
            "Smile and tease {obj} for being secretly soft",
            "Thank {obj} warmly and walk beside {obj} under the umbrella",
            "Hold the blazer back and dare {obj} to admit {subj} waited for you",
        ),
    ),
]

TROPE_MAP: dict[str, TropeStarter] = {t.id: t for t in TROPE_STARTERS}


def get_trope(trope_id: Optional[str]) -> Optional[TropeStarter]:
    if not trope_id:
        return None
    return TROPE_MAP.get(trope_id.strip().lower())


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
    r"\b(smile|smiling|blush|softly|gently|thank|trust|protect|care|stay|closer|hand|hug|kiss|love|miss|promise|help|laugh|tease|teasing|warm|safe|sorry|forgive|admire|beautiful|handsome|cute|sweet|hold|lean|whisper)\b",
    re.IGNORECASE,
)
_COLD_RE = re.compile(
    r"\b(hate|idiot|stupid|shut up|leave me alone|betray|kill|attack|punch|slap|disgusting|ugly|boring|go away|never trust|liar|pathetic|useless|enemy)\b",
    re.IGNORECASE,
)


def compute_affinity_delta(user_message: str, assistant_text: str) -> int:
    """Fast 0ms heuristic that shifts affinity based on player tone and scene energy."""
    u = (user_message or "").strip()
    a = (assistant_text or "").strip()
    warm_hits = len(_WARM_RE.findall(u))
    cold_hits = len(_COLD_RE.findall(u))
    bot_warm_hits = len(_WARM_RE.findall(a))

    if cold_hits > warm_hits:
        return -min(6, 2 + cold_hits)
    delta = 2  # Engaged turn baseline
    if len(u) >= 40:
        delta += 1
    if warm_hits > 0:
        delta += min(4, warm_hits + (1 if bot_warm_hits > 0 else 0))
    return max(-6, min(7, delta))


def build_character_secrets(bot: Optional[CharacterBot], affinity_score: int) -> list[dict]:
    """Generate 3 milestone-gated unlockable character secrets from the character's lore."""
    if bot is None:
        return []

    name = bot.name
    p = detect_character_pronouns(bot)
    raw_pool = " ".join(
        part.strip()
        for part in [
            bot.backstory or "",
            bot.personality_traits or "",
            bot.character_definition or "",
            bot.scenario or "",
            bot.tagline or "",
        ]
        if part and part.strip()
    )
    sentences = [
        s.strip()
        for s in re.split(r"(?<=[.!?])\s+", re.sub(r"\s+", " ", raw_pool))
        if len(s.strip()) >= 22
    ]

    def _pick(idx: int, fallback: str) -> str:
        if idx < len(sentences):
            snippet = sentences[idx]
            return snippet[:200] + ("..." if len(snippet) > 200 else "")
        return apply_pronouns(fallback, p)

    milestones = [
        (
            1,
            25,
            "First Crack in the Armor",
            _pick(
                0,
                f"Behind {name}'s composed exterior, {{subj}} quietly notices every small detail you say and remembers it long after the scene ends.",
            ),
        ),
        (
            2,
            55,
            "Hidden Motive",
            _pick(
                1,
                f"{name} rarely lets anyone this close — {{poss}} guarded habits exist because of a past promise {{subj}} swore never to break again.",
            ),
        ),
        (
            3,
            85,
            "Innermost Confession",
            _pick(
                2,
                f"More than anything, {name} fears losing the quiet refuge {{subj}} {{has}} started to find whenever you are in the room.",
            ),
        ),
    ]

    out: list[dict] = []
    for level, req, title, secret_text in milestones:
        unlocked = affinity_score >= req
        out.append(
            {
                "level": level,
                "required_affinity": req,
                "title": title,
                "unlocked": unlocked,
                "content": secret_text if unlocked else f"Reach {req} Affinity to unlock this secret.",
            }
        )
    return out


def generate_turn_choices(
    *,
    speaker_name: str,
    assistant_text: str,
    affinity_score: int = 15,
    is_story: bool = False,
    bot: Optional[CharacterBot] = None,
) -> list[str]:
    """Build 3 crisp, contextual Visual-Novel quick choices using the character's pronouns."""
    p = detect_character_pronouns(bot, extra_text=assistant_text)
    text = (assistant_text or "").lower()
    target = speaker_name.strip() if speaker_name and speaker_name.lower() != "scene" else p.obj
    is_question = "?" in assistant_text
    has_offer = any(w in text for w in ("hand", "come", "follow", "join", "take", "offer", "deal", "promise", "stay"))
    has_tension = any(w in text for w in ("blade", "danger", "warning", "enemy", "secret", "shadow", "trap", "lie", "hide"))
    is_close = affinity_score >= 50

    if is_story:
        c1 = (
            f"Step forward and confront {target} directly"
            if has_tension
            else f"Play along with {target} and push the scene forward"
        )
        c2 = (
            f"Ask {target} what {{subj}}{{be_contr}} really hiding"
            if is_question or has_tension
            else "Look around the room for a hidden clue or opening"
        )
        c3 = (
            f"Take {target}'s hand and see where this leads"
            if has_offer or is_close
            else f"Keep your guard up and test {target}'s reaction"
        )
        return [apply_pronouns(c1, p), apply_pronouns(c2, p), apply_pronouns(c3, p)]

    # 1-on-1 Otome / Character Chat choices
    if has_offer:
        c1 = f"Accept {target}'s offer and step a little closer"
    elif is_close:
        c1 = f"Lean in slightly and tease {target} with a soft smile"
    else:
        c1 = f"Hold {target}'s gaze and call {{poss}} bluff playfully"

    if is_question:
        c2 = f"Answer {target} honestly, then ask a bold question back"
    elif has_tension:
        c2 = f"Ask {target} what {{subj}}{{be_contr}} really trying to protect"
    else:
        c2 = f"Ask {target} what's really on {{poss}} mind right now"

    if has_tension:
        c3 = "Stand your ground and refuse to back down"
    elif is_close:
        c3 = f"Brush past {target} softly to see if {{subj}} stops you"
    else:
        c3 = f"Act unbothered and turn away to test {target}'s reaction"

    # Handle plural conjugation for "stop" when neutral they/them is used
    if p is NEUTRAL_PRONOUNS:
        c3 = c3.replace("{subj} stops you", "{subj} stop you")

    return [apply_pronouns(c1, p), apply_pronouns(c2, p), apply_pronouns(c3, p)]
