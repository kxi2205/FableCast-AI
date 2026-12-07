from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.core.database import get_db
from app.core.security import get_current_user, get_optional_user
from app.models.character import CharacterBot
from app.models.user import User
from app.schemas.character import (
    CCv2ImportRequest,
    CharacterCardOut,
    CharacterCreate,
    CharacterDetailOut,
    CharacterUpdate,
    CreatorSummary,
    LorebookEntry,
)
from app.services.rag_service import index_character_knowledge

router = APIRouter(prefix="/api/characters", tags=["characters"])


def _clean_tags(tags: list[str]) -> list[str]:
    seen: set[str] = set()
    cleaned: list[str] = []
    for t in tags:
        val = t.strip().lower()[:30]
        if val and val not in seen:
            seen.add(val)
            cleaned.append(val)
    return cleaned[:12]


def _is_featured(dt: Optional[datetime]) -> bool:
    if dt is None:
        return False
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt > datetime.now(timezone.utc)


def _serialize_card(bot: CharacterBot) -> CharacterCardOut:
    return CharacterCardOut(
        id=bot.id,
        creator_id=bot.creator_id,
        creator=CreatorSummary.model_validate(bot.creator) if bot.creator else None,
        name=bot.name,
        tagline=bot.tagline,
        avatar_url=bot.avatar_url,
        short_description=bot.short_description,
        greeting=bot.greeting,
        alternate_greetings=bot.alternate_greetings or [],
        tags=bot.tags or [],
        content_rating=bot.content_rating,
        visibility=bot.visibility,
        definition_public=bot.definition_public,
        allow_story_casting=bot.allow_story_casting,
        chat_count=bot.chat_count,
        cast_count=bot.cast_count,
        like_count=bot.like_count or 0,
        is_featured=_is_featured(bot.featured_until),
        featured_until=bot.featured_until,
        created_at=bot.created_at,
        updated_at=bot.updated_at,
    )


def _serialize_detail(bot: CharacterBot, viewer: Optional[User]) -> CharacterDetailOut:
    is_owner = viewer is not None and viewer.id == bot.creator_id
    show_definition = is_owner or bot.definition_public

    base = _serialize_card(bot).model_dump()
    if show_definition:
        base.update(
            {
                "personality_traits": bot.personality_traits,
                "backstory": bot.backstory,
                "appearance": bot.appearance,
                "scenario": bot.scenario,
                "speaking_style": bot.speaking_style,
                "example_dialogues": bot.example_dialogues,
                "character_definition": bot.character_definition,
                "system_rules": bot.system_rules,
                "lorebook_entries": [
                    LorebookEntry(**entry) for entry in (bot.lorebook_entries or [])
                ],
            }
        )
    base["can_edit"] = is_owner
    return CharacterDetailOut(**base)


@router.get("/discover", response_model=list[CharacterCardOut])
async def discover_characters(
    q: Optional[str] = Query(default=None, max_length=100),
    tag: Optional[str] = Query(default=None, max_length=40),
    tags: Optional[str] = Query(default=None, max_length=240, description="Comma-separated multi-tag filter"),
    castable_only: bool = Query(default=False),
    sort: str = Query(default="popular", pattern="^(popular|newest)$"),
    limit: int = Query(default=60, ge=1, le=100),
    viewer: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(CharacterBot)
        .options(joinedload(CharacterBot.creator))
        .where(CharacterBot.visibility == "public")
    )

    if not (viewer and viewer.show_nsfw):
        stmt = stmt.where(CharacterBot.content_rating != "mature")

    if castable_only:
        stmt = stmt.where(CharacterBot.allow_story_casting.is_(True))

    if sort == "newest":
        stmt = stmt.order_by(CharacterBot.created_at.desc())
    else:
        stmt = stmt.order_by(CharacterBot.chat_count.desc(), CharacterBot.created_at.desc())

    required_tags: list[str] = []
    if tags:
        required_tags.extend(t.strip().lower() for t in tags.split(",") if t.strip())
    if tag and tag.strip().lower() not in required_tags:
        required_tags.append(tag.strip().lower())

    q_clean = q.strip().lower() if q and q.strip() else ""
    fetch_cap = 250 if (required_tags or q_clean) else limit
    result = await db.execute(stmt.limit(fetch_cap))
    bots = list(result.scalars().all())

    if q_clean:
        bots = [
            b
            for b in bots
            if q_clean in (b.name or "").lower()
            or q_clean in (b.tagline or "").lower()
            or q_clean in (b.short_description or "").lower()
            or any(q_clean in t.lower() for t in (b.tags or []))
        ]

    if required_tags:
        bots = [
            b
            for b in bots
            if all(req in [t.lower() for t in (b.tags or [])] for req in required_tags)
        ]

    cards = [_serialize_card(b) for b in bots]
    # Float actively boosted/featured characters to the top of Discover
    cards.sort(key=lambda c: c.is_featured, reverse=True)
    return cards[:limit]


@router.get("/mine", response_model=list[CharacterCardOut])
async def my_characters(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(CharacterBot)
        .options(selectinload(CharacterBot.creator))
        .where(CharacterBot.creator_id == current_user.id)
        .order_by(CharacterBot.updated_at.desc())
    )
    return [_serialize_card(b) for b in result.scalars().all()]


@router.post("", response_model=CharacterDetailOut, status_code=status.HTTP_201_CREATED)
async def create_character(
    payload: CharacterCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    bot = CharacterBot(
        creator_id=current_user.id,
        name=payload.name.strip(),
        tagline=payload.tagline.strip(),
        avatar_url=payload.avatar_url.strip(),
        short_description=payload.short_description.strip(),
        greeting=payload.greeting.strip(),
        alternate_greetings=[g.strip() for g in payload.alternate_greetings if g.strip()][:6],
        personality_traits=payload.personality_traits.strip(),
        backstory=payload.backstory.strip(),
        appearance=payload.appearance.strip(),
        scenario=payload.scenario.strip(),
        speaking_style=payload.speaking_style.strip(),
        example_dialogues=payload.example_dialogues.strip(),
        character_definition=payload.character_definition.strip(),
        system_rules=payload.system_rules.strip(),
        lorebook_entries=[e.model_dump() for e in payload.lorebook_entries],
        tags=_clean_tags(payload.tags),
        content_rating=payload.content_rating,
        visibility=payload.visibility,
        definition_public=payload.definition_public,
        allow_story_casting=payload.allow_story_casting,
    )
    db.add(bot)
    await db.flush()
    await index_character_knowledge(db, bot)
    await db.commit()
    await db.refresh(bot, attribute_names=["creator"])
    return _serialize_detail(bot, current_user)


@router.post("/import-ccv2", response_model=CharacterDetailOut, status_code=status.HTTP_201_CREATED)
async def import_character_card_v2(
    payload: CCv2ImportRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    raw = payload.card_json
    data = raw.get("data", raw) if isinstance(raw, dict) else {}
    name = str(data.get("name", "")).strip()
    greeting = str(data.get("first_mes") or data.get("greeting") or "").strip()
    if not name or not greeting:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid Character Card V2 JSON: 'name' and 'first_mes' (greeting) are required.",
        )

    lorebook_entries: list[dict] = []
    char_book = data.get("character_book")
    if isinstance(char_book, dict) and isinstance(char_book.get("entries"), list):
        for entry in char_book["entries"][:30]:
            if isinstance(entry, dict) and entry.get("content"):
                lorebook_entries.append(
                    {
                        "keywords": entry.get("keys") or entry.get("keywords") or [],
                        "title": str(entry.get("name") or entry.get("comment") or "")[:120],
                        "content": str(entry.get("content", ""))[:4000],
                    }
                )

    description_text = str(data.get("description", "")).strip()
    extensions = data.get("extensions") if isinstance(data.get("extensions"), dict) else {}
    fablecast_ext = extensions.get("fablecast") if isinstance(extensions.get("fablecast"), dict) else {}

    raw_avatar = str(
        fablecast_ext.get("avatar_url")
        or data.get("avatar")
        or data.get("avatar_url")
        or (raw.get("avatar") if isinstance(raw, dict) else "")
        or ""
    ).strip()
    avatar_url = "" if raw_avatar.lower() in {"none", "null"} else raw_avatar[:500]

    short_desc = (
        str(fablecast_ext.get("short_description")).strip()
        if "short_description" in fablecast_ext
        else description_text
    )[:1000]
    appearance = str(fablecast_ext.get("appearance", "")).strip()[:2000]
    speaking_style = str(fablecast_ext.get("speaking_style", "")).strip()[:2000]
    backstory = str(fablecast_ext.get("backstory", "")).strip()[:12000]
    char_def = (
        str(fablecast_ext.get("character_definition")).strip()
        if "character_definition" in fablecast_ext
        else description_text
    )[:32000]
    ext_rating = str(fablecast_ext.get("content_rating", "")).strip()
    content_rating = ext_rating if ext_rating in {"everyone", "teen", "mature"} else "teen"

    bot = CharacterBot(
        creator_id=current_user.id,
        name=name[:80],
        tagline=str(data.get("creator_notes", "")).strip()[:120] or f"Imported Character — {name[:60]}",
        short_description=short_desc,
        avatar_url=avatar_url,
        greeting=greeting[:4096],
        alternate_greetings=[
            str(g).strip()[:4096]
            for g in (data.get("alternate_greetings") or [])
            if str(g).strip()
        ][:6],
        personality_traits=str(data.get("personality", "")).strip()[:4000],
        appearance=appearance,
        speaking_style=speaking_style,
        backstory=backstory,
        scenario=str(data.get("scenario", "")).strip()[:4000],
        example_dialogues=str(data.get("mes_example", "")).strip()[:12000],
        character_definition=char_def,
        system_rules=str(data.get("system_prompt", "")).strip()[:4000],
        lorebook_entries=lorebook_entries,
        tags=_clean_tags([str(t) for t in (data.get("tags") or [])]),
        content_rating=content_rating,
        visibility=payload.visibility,
        allow_story_casting=payload.allow_story_casting,
    )
    db.add(bot)
    await db.flush()
    await index_character_knowledge(db, bot)
    await db.commit()
    await db.refresh(bot, attribute_names=["creator"])
    return _serialize_detail(bot, current_user)


@router.get("/{character_id}", response_model=CharacterDetailOut)
async def get_character(
    character_id: str,
    viewer: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(CharacterBot)
        .options(selectinload(CharacterBot.creator))
        .where(CharacterBot.id == character_id)
    )
    bot = result.scalar_one_or_none()
    if not bot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Character not found.")

    if bot.visibility == "private" and (viewer is None or viewer.id != bot.creator_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This character is private.",
        )

    return _serialize_detail(bot, viewer)


@router.get("/{character_id}/export-ccv2")
async def export_character_card_v2(
    character_id: str,
    viewer: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(CharacterBot).where(CharacterBot.id == character_id))
    bot = result.scalar_one_or_none()
    if not bot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Character not found.")

    is_owner = viewer is not None and viewer.id == bot.creator_id
    if not is_owner and (bot.visibility == "private" or not bot.definition_public):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Character definition is private and cannot be exported.",
        )

    combined_desc = "\n\n".join(
        part
        for part in [
            bot.short_description,
            f"Appearance: {bot.appearance}" if bot.appearance else "",
            f"Backstory: {bot.backstory}" if bot.backstory else "",
            bot.character_definition,
        ]
        if part
    )

    return {
        "spec": "chara_card_v2",
        "spec_version": "2.0",
        "data": {
            "name": bot.name,
            "avatar": bot.avatar_url or "",
            "description": combined_desc,
            "personality": bot.personality_traits,
            "scenario": bot.scenario,
            "first_mes": bot.greeting,
            "mes_example": bot.example_dialogues,
            "alternate_greetings": bot.alternate_greetings or [],
            "system_prompt": bot.system_rules,
            "tags": bot.tags or [],
            "creator_notes": bot.tagline,
            "extensions": {
                "fablecast": {
                    "avatar_url": bot.avatar_url or "",
                    "short_description": bot.short_description or "",
                    "appearance": bot.appearance or "",
                    "speaking_style": bot.speaking_style or "",
                    "backstory": bot.backstory or "",
                    "character_definition": bot.character_definition or "",
                    "content_rating": bot.content_rating or "teen",
                }
            },
            "character_book": {
                "name": f"{bot.name} Lorebook",
                "entries": [
                    {
                        "keys": e.get("keywords", []),
                        "name": e.get("title", ""),
                        "content": e.get("content", ""),
                        "enabled": True,
                    }
                    for e in (bot.lorebook_entries or [])
                ],
            },
        },
    }


@router.patch("/{character_id}", response_model=CharacterDetailOut)
async def update_character(
    character_id: str,
    payload: CharacterUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(CharacterBot)
        .options(selectinload(CharacterBot.creator))
        .where(CharacterBot.id == character_id)
    )
    bot = result.scalar_one_or_none()
    if not bot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Character not found.")
    if bot.creator_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the creator can edit this character.")

    updates = payload.model_dump(exclude_unset=True)
    if "tags" in updates and updates["tags"] is not None:
        updates["tags"] = _clean_tags(updates["tags"])
    if "alternate_greetings" in updates and updates["alternate_greetings"] is not None:
        updates["alternate_greetings"] = [
            g.strip() for g in updates["alternate_greetings"] if g.strip()
        ][:6]
    if "lorebook_entries" in updates and updates["lorebook_entries"] is not None:
        updates["lorebook_entries"] = [
            e.model_dump() if hasattr(e, "model_dump") else e for e in updates["lorebook_entries"]
        ]

    for field, value in updates.items():
        if isinstance(value, str):
            value = value.strip()
        setattr(bot, field, value)

    await index_character_knowledge(db, bot)
    await db.commit()
    await db.refresh(bot)
    return _serialize_detail(bot, current_user)


@router.delete("/{character_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_character(
    character_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(CharacterBot).where(CharacterBot.id == character_id))
    bot = result.scalar_one_or_none()
    if not bot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Character not found.")
    if bot.creator_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the creator can delete this character.")

    await db.delete(bot)
    await db.commit()
