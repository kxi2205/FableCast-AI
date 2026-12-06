from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from urllib.parse import quote_plus

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.character import CharacterBot
from app.models.chat import ChatSession
from app.models.community import UserReaction
from app.models.story import Story
from app.models.user import User, UserPersona
from app.schemas.character import CreatorSummary
from app.schemas.chat import ChatCharacterSummary, ChatStorySummary, MessageOut
from app.schemas.community import (
    CastCreditOut,
    MyReactionsOut,
    PublishedPlaythroughCard,
    PublishedPlaythroughDetail,
    PublishPlaythroughRequest,
    ToggleReactionRequest,
    ToggleReactionResponse,
)
from app.services.story_engine import resolve_story_cast

router = APIRouter(tags=["community"])


async def _build_cast_credits(
    db: AsyncSession, session: ChatSession
) -> list[CastCreditOut]:
    if session.mode != "story_playthrough" or not session.story:
        return []
    assignments = session.cast_assignments or {}
    bot_ids = [bid for bid in assignments.values() if bid]
    bots_by_id: dict[str, CharacterBot] = {}
    if bot_ids:
        res = await db.execute(
            select(CharacterBot)
            .options(selectinload(CharacterBot.creator))
            .where(CharacterBot.id.in_(bot_ids))
        )
        bots_by_id = {b.id: b for b in res.scalars().all()}

    user_name = session.user.display_name if session.user else "Player"
    if session.user_persona_id:
        p_res = await db.execute(
            select(UserPersona).where(UserPersona.id == session.user_persona_id)
        )
        persona = p_res.scalar_one_or_none()
        if persona:
            user_name = persona.name

    resolved = resolve_story_cast(
        story=session.story,
        cast_assignments=assignments,
        bots_by_id=bots_by_id,
        user_role_id=session.user_role_id,
        user_display_name=user_name,
    )
    return [
        CastCreditOut(
            role_id=m.role.id,
            slot_type=m.role.slot_type,
            role_name=m.role.role_name,
            default_character_name=m.role.character_name,
            active_name=m.active_name,
            avatar_url=m.avatar_url,
            is_recast=m.is_recast,
            is_user_role=m.is_user_role,
            character_bot_id=m.bot.id if m.bot else None,
            bot_creator_username=(
                m.bot.creator.username if m.bot and m.bot.creator else None
            ),
        )
        for m in resolved
    ]


async def _serialize_playthrough_card(
    db: AsyncSession, session: ChatSession
) -> PublishedPlaythroughCard:
    story_summary = None
    if session.story:
        aff_url = session.story.book_affiliate_url or ""
        if not aff_url and session.story.source_type == "imported":
            tag = get_settings().amazon_associate_tag.strip()
            q = quote_plus(f"{session.story.title} book")
            aff_url = f"https://www.amazon.com/s?k={q}" + (f"&tag={quote_plus(tag)}" if tag else "")
        story_summary = ChatStorySummary(
            id=session.story.id,
            title=session.story.title,
            genre=session.story.genre,
            synopsis=session.story.synopsis,
            source_type=session.story.source_type,
            book_affiliate_url=aff_url,
            chapter_count=len(session.story.chapters or []),
        )
    credits = await _build_cast_credits(db, session)
    return PublishedPlaythroughCard(
        id=session.id,
        mode=session.mode,
        narrative_mode=session.narrative_mode,
        published_title=session.published_title or session.title,
        published_summary=session.published_summary or "",
        published_at=session.published_at,
        author=CreatorSummary.model_validate(session.user) if session.user else None,
        story=story_summary,
        character=(
            ChatCharacterSummary.model_validate(session.character)
            if session.character
            else None
        ),
        cast_credits=credits,
        message_count=len([m for m in (session.messages or []) if m.is_active is not False]),
        view_count=session.view_count or 0,
        like_count=session.like_count or 0,
    )


# --- Publish / Unpublish a Chat or Story Playthrough ---


@router.post("/api/chats/{session_id}/publish", response_model=PublishedPlaythroughCard)
async def publish_playthrough(
    session_id: str,
    payload: PublishPlaythroughRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(ChatSession)
        .options(
            selectinload(ChatSession.user),
            selectinload(ChatSession.character),
            selectinload(ChatSession.story).selectinload(Story.chapters),
            selectinload(ChatSession.story).selectinload(Story.roles),
            selectinload(ChatSession.messages),
        )
        .where(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
    )
    session = res.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")
    if not session.messages:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot publish an empty session.",
        )

    session.is_published = True
    session.published_title = payload.published_title.strip()
    session.published_summary = payload.published_summary.strip()
    session.published_at = session.published_at or datetime.now(timezone.utc)
    await db.commit()
    return await _serialize_playthrough_card(db, session)


@router.post("/api/chats/{session_id}/unpublish", status_code=status.HTTP_204_NO_CONTENT)
async def unpublish_playthrough(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(ChatSession).where(
            ChatSession.id == session_id, ChatSession.user_id == current_user.id
        )
    )
    session = res.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")
    session.is_published = False
    await db.commit()


# --- Public Community Playthrough Feed & Reader ---


@router.get("/api/playthroughs", response_model=list[PublishedPlaythroughCard])
async def list_published_playthroughs(
    q: Optional[str] = Query(default=None, max_length=100),
    mode: Optional[str] = Query(default=None, pattern="^(all|story_playthrough|character_chat)$"),
    sort: str = Query(default="newest", pattern="^(popular|newest)$"),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(ChatSession)
        .options(
            selectinload(ChatSession.user),
            selectinload(ChatSession.character),
            selectinload(ChatSession.story).selectinload(Story.chapters),
            selectinload(ChatSession.story).selectinload(Story.roles),
            selectinload(ChatSession.messages),
        )
        .where(ChatSession.is_published.is_(True))
    )
    if mode and mode != "all":
        stmt = stmt.where(ChatSession.mode == mode)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                ChatSession.published_title.ilike(like),
                ChatSession.published_summary.ilike(like),
                ChatSession.title.ilike(like),
            )
        )
    if sort == "popular":
        stmt = stmt.order_by(
            ChatSession.like_count.desc(),
            ChatSession.view_count.desc(),
            ChatSession.published_at.desc(),
        )
    else:
        stmt = stmt.order_by(ChatSession.published_at.desc(), ChatSession.updated_at.desc())

    res = await db.execute(stmt.limit(50))
    sessions = list(res.scalars().all())
    return [await _serialize_playthrough_card(db, s) for s in sessions]


@router.get("/api/playthroughs/{session_id}", response_model=PublishedPlaythroughDetail)
async def get_published_playthrough(
    session_id: str,
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(ChatSession)
        .options(
            selectinload(ChatSession.user),
            selectinload(ChatSession.character),
            selectinload(ChatSession.story).selectinload(Story.chapters),
            selectinload(ChatSession.story).selectinload(Story.roles),
            selectinload(ChatSession.messages),
        )
        .where(ChatSession.id == session_id, ChatSession.is_published.is_(True))
    )
    session = res.scalar_one_or_none()
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Published playthrough not found.",
        )

    session.view_count = (session.view_count or 0) + 1
    await db.commit()

    card = await _serialize_playthrough_card(db, session)
    active_msgs = [m for m in (session.messages or []) if m.is_active is not False]
    return PublishedPlaythroughDetail(
        **card.model_dump(),
        messages=[MessageOut.model_validate(m) for m in active_msgs],
    )


# --- Likes & Bookmarks Across Bots, Stories, and Playthroughs ---


@router.get("/api/community/mine", response_model=MyReactionsOut)
async def get_my_reactions(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(UserReaction).where(UserReaction.user_id == current_user.id)
    )
    out = MyReactionsOut()
    for r in res.scalars().all():
        if r.target_type == "character" and r.reaction_type == "like":
            out.liked_characters.append(r.target_id)
        elif r.target_type == "character" and r.reaction_type == "bookmark":
            out.bookmarked_characters.append(r.target_id)
        elif r.target_type == "story" and r.reaction_type == "like":
            out.liked_stories.append(r.target_id)
        elif r.target_type == "story" and r.reaction_type == "bookmark":
            out.bookmarked_stories.append(r.target_id)
        elif r.target_type == "playthrough" and r.reaction_type == "like":
            out.liked_playthroughs.append(r.target_id)
        elif r.target_type == "playthrough" and r.reaction_type == "bookmark":
            out.bookmarked_playthroughs.append(r.target_id)
    return out


@router.post("/api/community/toggle", response_model=ToggleReactionResponse)
async def toggle_reaction(
    payload: ToggleReactionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Verify target exists
    target_obj = None
    if payload.target_type == "character":
        target_obj = (
            await db.execute(select(CharacterBot).where(CharacterBot.id == payload.target_id))
        ).scalar_one_or_none()
    elif payload.target_type == "story":
        target_obj = (
            await db.execute(select(Story).where(Story.id == payload.target_id))
        ).scalar_one_or_none()
    elif payload.target_type == "playthrough":
        target_obj = (
            await db.execute(
                select(ChatSession).where(
                    ChatSession.id == payload.target_id, ChatSession.is_published.is_(True)
                )
            )
        ).scalar_one_or_none()

    if target_obj is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target item not found.")

    existing = (
        await db.execute(
            select(UserReaction).where(
                UserReaction.user_id == current_user.id,
                UserReaction.target_type == payload.target_type,
                UserReaction.target_id == payload.target_id,
                UserReaction.reaction_type == payload.reaction_type,
            )
        )
    ).scalar_one_or_none()

    if existing:
        await db.delete(existing)
        active = False
        if payload.reaction_type == "like":
            target_obj.like_count = max(0, (target_obj.like_count or 0) - 1)
    else:
        db.add(
            UserReaction(
                user_id=current_user.id,
                target_type=payload.target_type,
                target_id=payload.target_id,
                reaction_type=payload.reaction_type,
            )
        )
        active = True
        if payload.reaction_type == "like":
            target_obj.like_count = (target_obj.like_count or 0) + 1

    await db.commit()
    return ToggleReactionResponse(
        target_type=payload.target_type,
        target_id=payload.target_id,
        reaction_type=payload.reaction_type,
        active=active,
        like_count=target_obj.like_count if payload.reaction_type == "like" else None,
    )
