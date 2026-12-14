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
                '"Hiding? Hardly. I was just deciding how to ruin everyone\'s expectations tonight."\n\n'
                "{{user}} steps away from the velvet curtains and meets {{char}}'s gaze calmly, smoothing down the banquet attire before walking right up to {obj}.\n\n"
                '"Let\'s go downstairs. Try to keep up."',
            ),
            (
                "Ask why {subj} came to warn you",
                '"Wait — why are you even up here instead of waiting by the heroine\'s side?"\n\n'
                "{{user}} tilts a head suspiciously, studying {{char}}'s expression in the candlelight while keeping a careful step between them.\n\n"
                '"Don\'t tell me you actually came to warn me."',
            ),
            (
                "Propose a secret deal before the banquet",
                '"Before we walk into that viper\'s nest, how about we make a deal?"\n\n'
                "{{user}} smirks faintly and steps closer to {{char}}, lowering a voice so no servant outside the hall can hear.\n\n"
                '"Back me up tonight, and I\'ll give you something far more useful than a scandal."',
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
                '"Big talk for someone lounging on the roof while I\'m the one carrying the lantern."\n\n'
                "{{user}} plants a hand on a hip and grins up at {{char}} under the moonlight, completely unfazed by {poss} sharp tone.\n\n"
                '"Come down here and show me what \'keeping up\' looks like."',
            ),
            (
                "Ask what {subj}{be_contr} guarding up there",
                '"And who exactly put you in charge of watching the shrine at midnight?"\n\n'
                "{{user}} lifts the lantern higher, letting the warm glow spill up toward {{char}}'s perch on the eaves.\n\n"
                '"Are you actually guarding this place, or just bored?"',
            ),
            (
                "Ignore {poss} teasing & tend the shrine",
                '"Noted. Feel free to stay up there and supervise, then."\n\n'
                "{{user}} sets the lantern neatly on the stone steps and calmly begins straightening the fallen talismans, pretending not to notice {{char}} watching.\n\n"
                '"Unless you plan on helping instead of lecturing."',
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
                '"Careful — if you keep acting this thoughtful, people might think you\'ve gone soft on me."\n\n'
                "{{user}} catches the cloak cleanly and wraps it around soaked shoulders, shooting {{char}} an amused sidelong glance across the firelight.",
            ),
            (
                "Ask why {subj} really chose this truce",
                '"You could\'ve left me out in the storm and made your job easier."\n\n'
                "{{user}} moves a little closer to the crackling fire, eyes fixed steadily on {{char}} as thunder rumbles overhead.\n\n"
                '"So why call a truce tonight?"',
            ),
            (
                "Fire back a sharp retort",
                '"Bold of you to assume you\'re the one who\'ll win next time."\n\n'
                "{{user}} drapes the cloak over one shoulder without letting a guard drop, resting a hand casually near a weapon while meeting {{char}}'s eyes.",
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
    user_name: str = "You",
) -> list[dict[str, str]]:
    """Build 3 crisp Visual-Novel choice buttons, each expanding into a rich dialogue + scene message."""
    p = detect_character_pronouns(bot, extra_text=assistant_text)
    text = (assistant_text or "").lower()
    target = speaker_name.strip() if speaker_name and speaker_name.lower() != "scene" else p.obj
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
                f'"Enough games, {target}. Say what you actually mean."\n\n'
                f"{actor} steps forward into the open, refusing to blink as tension tightens across the room.",
            )
            if has_tension
            else _opt(
                f"Play along with {target}",
                f'"Alright, {target} — let\'s see where this leads."\n\n'
                f"{actor} flashes a composed smile and moves right along with {target}, quietly watching everyone else's reactions.",
            )
        )
        o2 = (
            _opt(
                f"Ask what {target} is hiding",
                f'"You\'re leaving something out, {target}. What aren\'t you telling me?"\n\n'
                f"{actor} narrows eyes slightly, studying {target}'s face for the slightest slip.",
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
                f"Take {target}'s hand & move",
                f'"Fine — I\'m trusting you on this."\n\n'
                f"{actor} reaches out and takes {target}'s hand without hesitating, stepping forward into the next turn of the story.",
            )
            if has_offer or is_close
            else _opt(
                f"Keep your guard up",
                f'"Slow down. I\'m not walking into this blind."\n\n'
                f"{actor} holds ground calmly, watching {target} closely to see how {{subj}} reacts.",
            )
        )
        return [o1, o2, o3]

    # 1-on-1 Otome / Character Chat choices (short button label + full dialogue & scene message)
    if has_offer:
        o1 = _opt(
            f"Accept {target}'s offer & step closer",
            f'"Alright... you\'ve got a deal."\n\n'
            f"{actor} steps a little closer to {target}, meeting {{poss}} eyes with a quiet smile that lingers a beat longer than expected.",
        )
    elif is_close:
        o1 = _opt(
            f"Lean in & tease {target} softly",
            f'"You know, you\'re surprisingly easy to read when you look at me like that."\n\n'
            f"{actor} leans in slightly with a soft, teasing smile, watching closely to see if {target} will keep {{poss}} composure.",
        )
    else:
        o1 = _opt(
            f"Hold {{poss}} gaze & call {{poss}} bluff",
            f'"Oh, please — you\'re trying way too hard to sound unbothered."\n\n'
            f"{actor} holds {target}'s gaze without flinching, a playful smirk tugging at the corner of the mouth as silence stretches between them.",
        )

    if is_question:
        o2 = _opt(
            f"Answer honestly & flip the question",
            f'"If you really want the truth, I\'m still figuring it out myself."\n\n'
            f"{actor} lets out a quiet breath and looks straight back at {target}.\n\n"
            f'"Your turn — why are you watching me so closely?"',
        )
    elif has_tension:
        o2 = _opt(
            f"Ask what {{subj}}{{be_contr}} protecting",
            f'"You don\'t guard yourself like that for no reason, {target}."\n\n'
            f"{actor} softens the tone slightly, stepping just close enough to read the flicker in {target}'s eyes.\n\n"
            '"What are you really trying to protect?"',
        )
    else:
        o2 = _opt(
            f"Ask what's really on {{poss}} mind",
            f'"You\'ve been quiet for a second there — what are you actually thinking?"\n\n'
            f"{actor} tilts a head curiously, resting an arm loosely and waiting for {target} to drop the rehearsed answer.",
        )

    if has_tension:
        o3 = _opt(
            "Stand your ground & push back",
            f'"Don\'t try to intimidate me, {target}. It won\'t work."\n\n'
            f"{actor} stands firm without stepping back an inch, chin lifted and gaze locked steadily onto {{obj}}.",
        )
    elif is_close:
        o3 = _opt(
            f"Brush past {target} to see if {{subj}} stops you",
            f'"Well, if that\'s all you have to say, I guess I\'ll head out."\n\n'
            f"{actor} turns smoothly and brushes just past {target}'s shoulder, half-smiling — clearly testing whether {{subj}} will reach out and stop it.",
        )
    else:
        o3 = _opt(
            f"Act unbothered & test {{poss}} reaction",
            f'"Suit yourself. I wasn\'t asking for your approval anyway."\n\n'
            f"{actor} turns half-away with an unbothered shrug, glancing back over a shoulder just enough to catch {target}'s reaction.",
        )

    if p is NEUTRAL_PRONOUNS:
        o3["label"] = o3["label"].replace("they stops you", "they stop you")

    return [o1, o2, o3]
