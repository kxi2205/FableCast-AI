import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.core.config import get_settings
from app.core.database import AsyncSessionLocal, get_db
from app.core.security import get_current_user
from app.models.character import CharacterBot
from app.models.chat import ChatSession, Message
from app.models.rag import RagChunk
from app.models.story import Story
from app.models.user import User, UserPersona
from app.schemas.chat import (
    ActiveCastMemberOut,
    CharacterSecretOut,
    ChatCharacterSummary,
    ChatSessionCreate,
    ChatSessionDetail,
    ChatSessionSummary,
    ChatSessionUpdate,
    ChatStorySummary,
    MemoryChunkOut,
    MessageOut,
    MessageUpdateRequest,
    PinMemoryRequest,
    SendMessageRequest,
    SendMessageResponse,
    SessionMemoryOverview,
    StoryChapterGuideOut,
    StoryPlaythroughCreate,
    SuggestedChoiceOut,
    SwitchVariantRequest,
)
from app.services.llm_router import generate_character_reply
from app.services.prompt_builder import (
    build_character_system_prompt,
    expand_macros,
    format_history_for_llm,
)
from app.services.rag_service import (
    add_session_memory,
    consolidate_session_memory,
    retrieve_relevant_chunks,
)
from app.services.otome_engine import (
    TROPE_STARTERS,
    apply_pronouns,
    build_character_secrets,
    compute_affinity_delta,
    detect_character_pronouns,
    generate_turn_choices,
    generate_unlocked_secret,
    get_affinity_meta,
    get_trope,
    normalize_choices,
    short_character_name,
)
from app.services.story_engine import (
    generate_story_opening,
    generate_story_turn,
    resolve_story_cast,
)

router = APIRouter(prefix="/api/chats", tags=["chats"])

FREE_RETRY_LIMIT = 20


def _active_messages(messages: list[Message]) -> list[Message]:
    return [m for m in messages if m.is_active is not False]


def _last_turn_variant_meta(messages: list[Message]) -> tuple[Optional[str], int, int]:
    active = _active_messages(messages)
    if not active or not any(m.sender_type == "user" for m in active):
        return None, 0, 1
    if active[-1].sender_type == "user":
        return None, 0, 1
    target_group = active[-1].turn_group_id
    group_all = [m for m in messages if m.turn_group_id == target_group]
    variant_indices = sorted({m.variant_index or 0 for m in group_all})
    active_idx = active[-1].variant_index or 0
    return target_group, active_idx, max(1, len(variant_indices))


async def _resolve_persona(
    db: AsyncSession, user: User, persona_id: Optional[str]
) -> Optional[UserPersona]:
    if persona_id:
        res = await db.execute(
            select(UserPersona).where(
                UserPersona.id == persona_id, UserPersona.user_id == user.id
            )
        )
        return res.scalar_one_or_none()
    res = await db.execute(
        select(UserPersona).where(
            UserPersona.user_id == user.id, UserPersona.is_default.is_(True)
        )
    )
    return res.scalar_one_or_none()


async def _load_bots_for_cast(
    db: AsyncSession, cast_assignments: dict[str, Optional[str]]
) -> dict[str, CharacterBot]:
    bot_ids = [bid for bid in cast_assignments.values() if bid]
    if not bot_ids:
        return {}
    res = await db.execute(select(CharacterBot).where(CharacterBot.id.in_(bot_ids)))
    return {b.id: b for b in res.scalars().all()}


def _serialize_summary(session: ChatSession) -> ChatSessionSummary:
    active_msgs = _active_messages(list(session.messages or []))
    last_preview = ""
    if active_msgs:
        last_preview = active_msgs[-1].content[:120]

    story_summary = None
    if session.story:
        story_summary = ChatStorySummary(
            id=session.story.id,
            title=session.story.title,
            genre=session.story.genre,
            synopsis=session.story.synopsis,
            chapter_count=len(session.story.chapters or []),
        )

    return ChatSessionSummary(
        id=session.id,
        mode=session.mode,
        narrative_mode=session.narrative_mode,
        character_id=session.character_id,
        character=(
            ChatCharacterSummary.model_validate(session.character)
            if session.character
            else None
        ),
        story_id=session.story_id,
        story=story_summary,
        user_persona_id=session.user_persona_id,
        user_role_id=session.user_role_id,
        title=session.title,
        greeting_index=session.greeting_index,
        current_chapter_index=session.current_chapter_index or 0,
        is_published=bool(session.is_published),
        published_title=session.published_title or "",
        published_summary=session.published_summary or "",
        created_at=session.created_at,
        updated_at=session.updated_at,
        last_message_preview=last_preview,
    )


@router.get("/tropes")
async def list_trope_starters():
    return [
        {
            "id": t.id,
            "title": t.title,
            "short_title": t.short_title,
            "badge": t.badge,
            "tagline": t.tagline,
        }
        for t in TROPE_STARTERS
    ]


@router.get("", response_model=list[ChatSessionSummary])
async def list_chats(
    character_id: Optional[str] = None,
    story_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(ChatSession)
        .options(
            selectinload(ChatSession.character),
            selectinload(ChatSession.story).selectinload(Story.chapters),
            selectinload(ChatSession.messages),
        )
        .where(ChatSession.user_id == current_user.id)
    )
    if character_id:
        stmt = stmt.where(
            ChatSession.mode == "character_chat",
            ChatSession.character_id == character_id,
        ).order_by(ChatSession.created_at.desc())
    elif story_id:
        stmt = stmt.where(
            ChatSession.mode == "story_playthrough",
            ChatSession.story_id == story_id,
        ).order_by(ChatSession.created_at.desc())
    else:
        stmt = stmt.order_by(ChatSession.updated_at.desc())

    result = await db.execute(stmt.limit(200))
    return [_serialize_summary(s) for s in result.scalars().all()]


@router.post("", response_model=ChatSessionDetail, status_code=status.HTTP_201_CREATED)
async def create_chat(
    payload: ChatSessionCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    bot_res = await db.execute(
        select(CharacterBot).where(CharacterBot.id == payload.character_id)
    )
    bot = bot_res.scalar_one_or_none()
    if not bot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Character not found.")
    if bot.visibility == "private" and bot.creator_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Character is private.")

    persona = await _resolve_persona(db, current_user, payload.user_persona_id)
    user_name = persona.name if persona else current_user.display_name

    trope = get_trope(payload.trope_id)
    greetings = [bot.greeting] + list(bot.alternate_greetings or [])
    g_index = payload.greeting_index if 0 <= payload.greeting_index < len(greetings) else 0
    bot_pronouns = detect_character_pronouns(bot)
    if trope:
        opening_scene = apply_pronouns(
            expand_macros(trope.scene_narration, bot.name, user_name), bot_pronouns
        )
        opening_text = apply_pronouns(
            expand_macros(trope.opening_line, bot.name, user_name), bot_pronouns
        )
        short_bot = short_character_name(bot.name)
        initial_choices = [
            {
                "label": apply_pronouns(expand_macros(lbl, short_bot, user_name), bot_pronouns),
                "message": apply_pronouns(expand_macros(msg, short_bot, user_name), bot_pronouns),
            }
            for lbl, msg in trope.starter_choices
        ]
        session_title = f"{bot.name} — {trope.short_title}"
    else:
        opening_scene = expand_macros(bot.scenario, bot.name, user_name) if bot.scenario else ""
        opening_text = expand_macros(greetings[g_index], bot.name, user_name)
        initial_choices = generate_turn_choices(
            speaker_name=bot.name,
            assistant_text=opening_text,
            affinity_score=15,
            is_story=False,
            bot=bot,
            user_name=user_name,
        )
        session_title = f"Chat with {bot.name}"

    session = ChatSession(
        user_id=current_user.id,
        mode="character_chat",
        narrative_mode=payload.narrative_mode,
        character_id=bot.id,
        user_persona_id=persona.id if persona else None,
        title=session_title[:160],
        greeting_index=g_index,
        affinity_score=10,
        suggested_choices=initial_choices,
        trope_id=trope.id if trope else "",
    )
    db.add(session)
    await db.flush()

    turn_id = str(uuid.uuid4())
    if payload.narrative_mode == "split_scene" and opening_scene:
        db.add(
            Message(
                session_id=session.id,
                turn_group_id=turn_id,
                sequence_index=0,
                sender_type="narrator",
                message_type="narration",
                speaker_name="Scene",
                content=opening_scene,
            )
        )
        db.add(
            Message(
                session_id=session.id,
                turn_group_id=turn_id,
                sequence_index=1,
                sender_type="character",
                message_type="speech",
                speaker_name=bot.name,
                character_bot_id=bot.id,
                content=opening_text,
            )
        )
    else:
        combined_opening = f"*{opening_scene}*\n\n{opening_text}" if (trope and opening_scene) else opening_text
        db.add(
            Message(
                session_id=session.id,
                turn_group_id=turn_id,
                sequence_index=0,
                sender_type="character",
                message_type="classic_rp" if payload.narrative_mode == "classic_rp" else "speech",
                speaker_name=bot.name,
                character_bot_id=bot.id,
                content=combined_opening,
            )
        )

    bot.chat_count = (bot.chat_count or 0) + 1
    await db.commit()

    return await get_chat(session.id, current_user=current_user, db=db)


@router.post("/story", response_model=ChatSessionDetail, status_code=status.HTTP_201_CREATED)
async def create_story_playthrough(
    payload: StoryPlaythroughCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    story_res = await db.execute(
        select(Story)
        .options(selectinload(Story.chapters), selectinload(Story.roles))
        .where(Story.id == payload.story_id)
    )
    story = story_res.scalar_one_or_none()
    if not story:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found.")
    if story.status != "published" and story.author_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Story is not published.")

    valid_role_ids = {r.id for r in story.roles}
    cleaned_assignments: dict[str, Optional[str]] = {}
    for role_id, bot_id in (payload.cast_assignments or {}).items():
        if role_id in valid_role_ids and bot_id:
            cleaned_assignments[role_id] = bot_id

    # Free users can recast up to 2 roles freely; 3+ roles require Plus OR 1 free Reward Pass
    if len(cleaned_assignments) > 2 and (current_user.plan_tier or "free") != "plus":
        if (current_user.reward_credits or 0) >= 1:
            current_user.reward_credits -= 1
        else:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail="REWARD_OR_PLUS_REQUIRED:Free users can recast up to 2 roles. Watch a quick 15s unlock clip for a free Reward Pass or upgrade to Lunafable Plus to recast 3+ roles at once.",
            )

    bots_by_id = await _load_bots_for_cast(db, cleaned_assignments)
    for role_id, bot_id in list(cleaned_assignments.items()):
        if not bot_id:
            continue
        bot = bots_by_id.get(bot_id)
        if not bot:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assigned character bot not found.")
        if bot.visibility == "private" and bot.creator_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=f"{bot.name} is private.")
        if not bot.allow_story_casting and bot.creator_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"{bot.name} does not allow story recasting.",
            )
        bot.cast_count = (bot.cast_count or 0) + 1

    persona = await _resolve_persona(db, current_user, payload.user_persona_id)
    user_name = persona.name if persona else current_user.display_name
    user_role_id = payload.user_role_id if payload.user_role_id in valid_role_ids else None

    cast = resolve_story_cast(
        story=story,
        cast_assignments=cleaned_assignments,
        bots_by_id=bots_by_id,
        user_role_id=user_role_id,
        user_display_name=user_name,
    )

    session = ChatSession(
        user_id=current_user.id,
        mode="story_playthrough",
        narrative_mode=payload.narrative_mode,
        story_id=story.id,
        user_persona_id=persona.id if persona else None,
        user_role_id=user_role_id,
        title=story.title,
        cast_assignments=cleaned_assignments,
        current_chapter_index=0,
    )
    db.add(session)
    await db.flush()

    opening_blocks, _provider = await generate_story_opening(
        story=story,
        cast=cast,
        user=current_user,
        persona=persona,
        narrative_mode=payload.narrative_mode,
    )

    turn_id = str(uuid.uuid4())
    for idx, block in enumerate(opening_blocks):
        db.add(
            Message(
                session_id=session.id,
                turn_group_id=turn_id,
                sequence_index=idx,
                sender_type=block.sender_type,
                message_type=block.message_type,
                speaker_name=block.speaker_name,
                role_id=block.role_id,
                character_bot_id=block.character_bot_id,
                content=block.content,
            )
        )

    story.play_count = (story.play_count or 0) + 1
    await db.commit()

    return await get_chat(session.id, current_user=current_user, db=db)


@router.get("/{session_id}", response_model=ChatSessionDetail)
async def get_chat(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(ChatSession)
        .options(
            joinedload(ChatSession.character),
            joinedload(ChatSession.story).selectinload(Story.chapters),
            joinedload(ChatSession.story).selectinload(Story.roles),
            selectinload(ChatSession.messages),
        )
        .where(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .execution_options(populate_existing=True)
    )
    session = result.unique().scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")

    active_cast_out: list[ActiveCastMemberOut] = []
    if session.mode == "story_playthrough" and session.story:
        persona = await _resolve_persona(db, current_user, session.user_persona_id)
        user_name = persona.name if persona else current_user.display_name
        bots_by_id = await _load_bots_for_cast(db, session.cast_assignments or {})
        resolved = resolve_story_cast(
            story=session.story,
            cast_assignments=session.cast_assignments or {},
            bots_by_id=bots_by_id,
            user_role_id=session.user_role_id,
            user_display_name=user_name,
        )
        active_cast_out = [
            ActiveCastMemberOut(
                role_id=m.role.id,
                slot_type=m.role.slot_type,
                role_name=m.role.role_name,
                default_character_name=m.role.character_name,
                active_name=m.active_name,
                avatar_url=m.avatar_url,
                is_recast=m.is_recast,
                is_user_role=m.is_user_role,
                character_bot_id=m.bot.id if m.bot else None,
            )
            for m in resolved
        ]

    summary = _serialize_summary(session).model_dump()
    settings = get_settings()
    all_msgs = list(session.messages or [])
    active_msgs = _active_messages(all_msgs)
    last_group_id, last_var_idx, last_var_count = _last_turn_variant_meta(all_msgs)
    chapter_guides: list[StoryChapterGuideOut] = []
    if session.mode == "story_playthrough" and session.story and session.story.chapters:
        for ch in sorted(session.story.chapters, key=lambda c: c.chapter_number):
            beats = [str(b).strip() for b in (ch.extracted_plot_beats or []) if str(b).strip()]
            if not beats and ch.content_text:
                # Provide 2-3 clean opening guide beats even if the chapter wasn't scanned yet
                paras = [p.strip() for p in ch.content_text.split("\n") if len(p.strip()) > 30]
                beats = [p[:150].rstrip() + ("..." if len(p) > 150 else "") for p in paras[:3]]
            chapter_guides.append(
                StoryChapterGuideOut(
                    chapter_number=ch.chapter_number,
                    title=ch.title,
                    plot_beats=beats[:6],
                )
            )
    aff_score = 15 if session.affinity_score is None else int(session.affinity_score)
    aff_stage, aff_next = get_affinity_meta(aff_score)
    stored_choices = normalize_choices(session.suggested_choices)
    if not stored_choices and active_msgs:
        last_non_user = next((m for m in reversed(active_msgs) if m.sender_type != "user"), active_msgs[-1])
        persona = await _resolve_persona(db, current_user, session.user_persona_id)
        u_name = persona.name if persona else current_user.display_name
        stored_choices = generate_turn_choices(
            speaker_name=last_non_user.speaker_name or (session.character.name if session.character else "them"),
            assistant_text=last_non_user.content,
            affinity_score=aff_score,
            is_story=(session.mode == "story_playthrough"),
            bot=session.character,
            user_name=u_name,
        )
    secrets_out = [
        CharacterSecretOut(**s)
        for s in build_character_secrets(
            session.character,
            aff_score,
            stored_secrets=session.unlocked_secrets,
            story=session.story,
        )
    ]

    return ChatSessionDetail(
        **summary,
        messages=[MessageOut.model_validate(m) for m in active_msgs],
        active_cast=active_cast_out,
        story_chapters=chapter_guides,
        active_provider=settings.active_llm_provider,
        last_turn_group_id=last_group_id,
        last_turn_variant_index=last_var_idx,
        last_turn_variant_count=last_var_count,
        free_retry_limit=FREE_RETRY_LIMIT,
        affinity_score=aff_score,
        affinity_stage=aff_stage,
        affinity_next_milestone=aff_next,
        suggested_choices=[SuggestedChoiceOut(**c) for c in stored_choices[:3]],
        character_secrets=secrets_out,
        trope_id=session.trope_id or "",
    )


@router.patch("/{session_id}", response_model=ChatSessionDetail)
async def update_chat(
    session_id: str,
    payload: ChatSessionUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(ChatSession).where(
            ChatSession.id == session_id, ChatSession.user_id == current_user.id
        )
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")

    if payload.narrative_mode is not None:
        session.narrative_mode = payload.narrative_mode
    if payload.title is not None:
        session.title = payload.title.strip()
    if payload.current_chapter_index is not None:
        session.current_chapter_index = payload.current_chapter_index
    if "user_persona_id" in payload.model_fields_set:
        if payload.user_persona_id:
            persona = await _resolve_persona(db, current_user, payload.user_persona_id)
            if not persona:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Persona not found.")
            session.user_persona_id = persona.id
        else:
            session.user_persona_id = None

    session.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return await get_chat(session.id, current_user=current_user, db=db)


async def _consolidate_memory_bg(session_id: str) -> None:
    try:
        async with AsyncSessionLocal() as bg_db:
            res = await bg_db.execute(
                select(ChatSession)
                .options(selectinload(ChatSession.messages))
                .where(ChatSession.id == session_id)
            )
            sess = res.scalar_one_or_none()
            if not sess:
                return
            msgs = _active_messages(list(sess.messages or []))
            chunk = await consolidate_session_memory(bg_db, sess, msgs, force=False)
            if chunk is not None:
                await bg_db.commit()
    except Exception:
        pass


@router.post("/{session_id}/messages", response_model=SendMessageResponse)
async def send_message(
    session_id: str,
    payload: SendMessageRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(ChatSession)
        .options(
            joinedload(ChatSession.character),
            joinedload(ChatSession.story).selectinload(Story.chapters),
            joinedload(ChatSession.story).selectinload(Story.roles),
            selectinload(ChatSession.messages),
        )
        .where(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .execution_options(populate_existing=True)
    )
    session = result.unique().scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")

    persona = await _resolve_persona(db, current_user, session.user_persona_id)
    user_name = persona.name if persona else current_user.display_name

    user_msg = Message(
        session_id=session.id,
        turn_group_id=str(uuid.uuid4()),
        sequence_index=0,
        sender_type="user",
        message_type=payload.message_type,
        speaker_name=user_name,
        role_id=session.user_role_id,
        content=payload.content.strip(),
    )
    db.add(user_msg)
    await db.flush()

    all_messages = _active_messages(list(session.messages)) + [user_msg]
    reply_turn_id = str(uuid.uuid4())
    assistant_msgs: list[Message] = []

    if session.mode == "story_playthrough":
        if not session.story:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Story is no longer available.")
        bots_by_id = await _load_bots_for_cast(db, session.cast_assignments or {})
        cast = resolve_story_cast(
            story=session.story,
            cast_assignments=session.cast_assignments or {},
            bots_by_id=bots_by_id,
            user_role_id=session.user_role_id,
            user_display_name=user_name,
        )
        # Scoped RAG retrieval across story/book knowledge, recast bots' lore, and playthrough memory
        rag_story = await retrieve_relevant_chunks(
            db, user_msg.content, namespace="story_knowledge", story_id=session.story.id, top_k=4
        )
        recast_bot_ids = [m.bot.id for m in cast if m.bot]
        rag_chars = await retrieve_relevant_chunks(
            db,
            user_msg.content,
            namespace="character_knowledge",
            character_ids=recast_bot_ids,
            top_k=3,
        )
        rag_mem = await retrieve_relevant_chunks(
            db, user_msg.content, namespace="session_memory", session_id=session.id, top_k=3
        )
        story_blocks, provider_used = await generate_story_turn(
            story=session.story,
            cast=cast,
            user=current_user,
            persona=persona,
            recent_messages=all_messages,
            user_message=user_msg.content,
            narrative_mode=session.narrative_mode,
            current_chapter_index=session.current_chapter_index or 0,
            rag_story_snippets=[f"[{c.title}] {c.content}" for c in rag_story],
            rag_character_snippets=[f"[{c.title}] {c.content}" for c in rag_chars],
            rag_session_memories=[f"[{c.title}] {c.content}" for c in rag_mem],
        )
        if provider_used == "demo" and get_settings().active_llm_provider != "demo":
            await db.rollback()
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI servers are currently busy or out of capacity. Please try again in a moment.",
            )
        for idx, block in enumerate(story_blocks):
            msg = Message(
                session_id=session.id,
                turn_group_id=reply_turn_id,
                sequence_index=idx,
                sender_type=block.sender_type,
                message_type=block.message_type,
                speaker_name=block.speaker_name,
                role_id=block.role_id,
                character_bot_id=block.character_bot_id,
                content=block.content,
            )
            db.add(msg)
            assistant_msgs.append(msg)
    else:
        if not session.character:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The character for this chat is no longer available.",
            )
        bot = session.character
        rag_chars = await retrieve_relevant_chunks(
            db, user_msg.content, namespace="character_knowledge", character_ids=[bot.id], top_k=3
        )
        rag_mem = await retrieve_relevant_chunks(
            db, user_msg.content, namespace="session_memory", session_id=session.id, top_k=3
        )
        system_prompt = build_character_system_prompt(
            bot=bot,
            user=current_user,
            persona=persona,
            narrative_mode=session.narrative_mode,
            recent_messages=all_messages,
            latest_input=user_msg.content,
            rag_character_snippets=[f"[{c.title}] {c.content}" for c in rag_chars],
            rag_session_memories=[f"[{c.title}] {c.content}" for c in rag_mem],
            affinity_score=15 if session.affinity_score is None else int(session.affinity_score),
        )
        history = format_history_for_llm(all_messages)
        gen = await generate_character_reply(
            bot=bot,
            user_name=user_name,
            user_message=user_msg.content,
            system_prompt=system_prompt,
            history=history,
            narrative_mode=session.narrative_mode,
        )
        provider_used = gen.provider_used
        if provider_used == "demo" and get_settings().active_llm_provider != "demo":
            await db.rollback()
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI servers are currently busy or out of capacity. Please try again in a moment.",
            )
        for idx, block in enumerate(gen.blocks):
            msg = Message(
                session_id=session.id,
                turn_group_id=reply_turn_id,
                sequence_index=idx,
                sender_type=block.sender_type,
                message_type=block.message_type,
                speaker_name=block.speaker_name,
                character_bot_id=bot.id if block.sender_type == "character" else None,
                content=block.content,
            )
            db.add(msg)
            assistant_msgs.append(msg)

    combined_assistant_text = " ".join(m.content for m in assistant_msgs)
    old_affinity = 10 if session.affinity_score is None else int(session.affinity_score)
    prev_user_msgs = [m for m in all_messages[:-1] if m.sender_type == "user"]
    prev_user_text = prev_user_msgs[-1].content if prev_user_msgs else ""
    affinity_delta = compute_affinity_delta(
        user_msg.content,
        combined_assistant_text,
        current_score=old_affinity,
        bot=session.character,
        previous_user_message=prev_user_text,
    )
    new_affinity = max(-50, min(100, old_affinity + affinity_delta))
    session.affinity_score = new_affinity
    aff_stage, aff_next = get_affinity_meta(new_affinity)

    primary_speaker = next(
        (m.speaker_name for m in assistant_msgs if m.sender_type == "character" and m.speaker_name),
        None,
    )
    if not primary_speaker:
        primary_speaker = next(
            (m.speaker_name for m in reversed(all_messages) if m.sender_type == "character" and m.speaker_name),
            session.character.name if session.character else "",
        )
    new_choices = generate_turn_choices(
        speaker_name=primary_speaker,
        assistant_text=combined_assistant_text,
        affinity_score=new_affinity,
        is_story=(session.mode == "story_playthrough"),
        bot=session.character,
        user_name=user_name,
    )
    session.suggested_choices = new_choices

    saved_secrets = dict(session.unlocked_secrets or {})
    old_secrets = build_character_secrets(
        session.character,
        old_affinity,
        stored_secrets=saved_secrets,
        story=session.story,
    )
    probe_new = build_character_secrets(
        session.character,
        new_affinity,
        stored_secrets=saved_secrets,
        story=session.story,
    )
    newly_unlocked_secret = None
    for prev_s, curr_s in zip(old_secrets, probe_new):
        if not prev_s["unlocked"] and curr_s["unlocked"]:
            newly_unlocked_secret = curr_s["title"]
            lvl_key = str(curr_s["level"])
            if lvl_key not in saved_secrets:
                ai_secret = await generate_unlocked_secret(
                    level=curr_s["level"],
                    bot=session.character,
                    story=session.story,
                    persona=persona,
                    user_name=user_name,
                    recent_messages=all_messages + assistant_msgs,
                    current_chapter_index=session.current_chapter_index or 0,
                )
                if ai_secret:
                    saved_secrets[lvl_key] = ai_secret
                    session.unlocked_secrets = saved_secrets
            break

    new_secrets = build_character_secrets(
        session.character,
        new_affinity,
        stored_secrets=saved_secrets,
        story=session.story,
    )

    session.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(user_msg)
    for m in assistant_msgs:
        await db.refresh(m)

    background_tasks.add_task(_consolidate_memory_bg, session.id)

    return SendMessageResponse(
        user_message=MessageOut.model_validate(user_msg),
        assistant_messages=[MessageOut.model_validate(m) for m in assistant_msgs],
        provider_used=provider_used,
        memory_consolidated=False,
        affinity_score=new_affinity,
        affinity_delta=affinity_delta,
        affinity_stage=aff_stage,
        affinity_next_milestone=aff_next,
        suggested_choices=[SuggestedChoiceOut(**c) for c in new_choices],
        character_secrets=[CharacterSecretOut(**s) for s in new_secrets],
        newly_unlocked_secret=newly_unlocked_secret,
    )


@router.post("/{session_id}/regenerate", response_model=list[MessageOut])
async def regenerate_last_turn(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(ChatSession)
        .options(
            selectinload(ChatSession.character),
            selectinload(ChatSession.story).selectinload(Story.chapters),
            selectinload(ChatSession.story).selectinload(Story.roles),
            selectinload(ChatSession.messages),
        )
        .where(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .execution_options(populate_existing=True)
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")

    all_messages = list(session.messages)
    active_messages = _active_messages(all_messages)
    if not any(m.sender_type == "user" for m in active_messages):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Send a message first before regenerating a reply.",
        )

    last_msg = active_messages[-1]
    if last_msg.sender_type != "user":
        target_group = last_msg.turn_group_id
        group_msgs = [m for m in all_messages if m.turn_group_id == target_group]
        existing_variants = sorted({m.variant_index or 0 for m in group_msgs})
        retries_used = max(0, len(existing_variants) - 1)
        if (current_user.plan_tier or "free") != "plus" and retries_used >= FREE_RETRY_LIMIT:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail=(
                    f"Free plan includes up to {FREE_RETRY_LIMIT} retries per response. "
                    "Upgrade to Lunafable Plus for unlimited retries."
                ),
            )

        await db.execute(
            update(Message)
            .where(Message.session_id == session.id, Message.turn_group_id == target_group)
            .values(is_active=False)
        )
        reply_turn_id = target_group
        next_variant_index = (max(existing_variants) + 1) if existing_variants else 1
        messages = [m for m in active_messages if m.turn_group_id != target_group]
    else:
        reply_turn_id = str(uuid.uuid4())
        next_variant_index = 0
        messages = active_messages

    last_user = next((m for m in reversed(messages) if m.sender_type == "user"), None)
    if not last_user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No user prompt found.")

    persona = await _resolve_persona(db, current_user, session.user_persona_id)
    user_name = persona.name if persona else current_user.display_name
    new_msgs: list[Message] = []

    if session.mode == "story_playthrough" and session.story:
        bots_by_id = await _load_bots_for_cast(db, session.cast_assignments or {})
        cast = resolve_story_cast(
            story=session.story,
            cast_assignments=session.cast_assignments or {},
            bots_by_id=bots_by_id,
            user_role_id=session.user_role_id,
            user_display_name=user_name,
        )
        story_blocks, provider_used = await generate_story_turn(
            story=session.story,
            cast=cast,
            user=current_user,
            persona=persona,
            recent_messages=messages,
            user_message=last_user.content,
            narrative_mode=session.narrative_mode,
            current_chapter_index=session.current_chapter_index or 0,
        )
        if provider_used == "demo" and get_settings().active_llm_provider != "demo":
            await db.rollback()
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI servers are currently busy or out of capacity. Please try again in a moment.",
            )
        for idx, block in enumerate(story_blocks):
            msg = Message(
                session_id=session.id,
                turn_group_id=reply_turn_id,
                sequence_index=idx,
                variant_index=next_variant_index,
                is_active=True,
                sender_type=block.sender_type,
                message_type=block.message_type,
                speaker_name=block.speaker_name,
                role_id=block.role_id,
                character_bot_id=block.character_bot_id,
                content=block.content,
            )
            db.add(msg)
            new_msgs.append(msg)
    elif session.character:
        bot = session.character
        system_prompt = build_character_system_prompt(
            bot=bot,
            user=current_user,
            persona=persona,
            narrative_mode=session.narrative_mode,
            recent_messages=messages,
            latest_input=last_user.content,
        )
        history = format_history_for_llm(messages)
        gen = await generate_character_reply(
            bot=bot,
            user_name=user_name,
            user_message=last_user.content,
            system_prompt=system_prompt,
            history=history,
            narrative_mode=session.narrative_mode,
        )
        if gen.provider_used == "demo" and get_settings().active_llm_provider != "demo":
            await db.rollback()
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI servers are currently busy or out of capacity. Please try again in a moment.",
            )
        for idx, block in enumerate(gen.blocks):
            msg = Message(
                session_id=session.id,
                turn_group_id=reply_turn_id,
                sequence_index=idx,
                variant_index=next_variant_index,
                is_active=True,
                sender_type=block.sender_type,
                message_type=block.message_type,
                speaker_name=block.speaker_name,
                character_bot_id=bot.id if block.sender_type == "character" else None,
                content=block.content,
            )
            db.add(msg)
            new_msgs.append(msg)
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Target character or story unavailable.")

    session.updated_at = datetime.now(timezone.utc)
    await db.commit()
    for m in new_msgs:
        await db.refresh(m)

    return [MessageOut.model_validate(m) for m in new_msgs]


@router.patch("/{session_id}/turns/{turn_group_id}/variant", response_model=ChatSessionDetail)
async def switch_turn_variant(
    session_id: str,
    turn_group_id: str,
    payload: SwitchVariantRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sess_res = await db.execute(
        select(ChatSession).where(
            ChatSession.id == session_id, ChatSession.user_id == current_user.id
        )
    )
    session = sess_res.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")

    exists_res = await db.execute(
        select(Message.id).where(
            Message.session_id == session_id,
            Message.turn_group_id == turn_group_id,
            Message.variant_index == payload.variant_index,
        ).limit(1)
    )
    if not exists_res.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Response variant not found.",
        )

    await db.execute(
        update(Message)
        .where(Message.session_id == session_id, Message.turn_group_id == turn_group_id)
        .values(is_active=False)
    )
    await db.execute(
        update(Message)
        .where(
            Message.session_id == session_id,
            Message.turn_group_id == turn_group_id,
            Message.variant_index == payload.variant_index,
        )
        .values(is_active=True)
    )
    session.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return await get_chat(session_id, current_user=current_user, db=db)


@router.patch("/{session_id}/messages/{message_id}", response_model=ChatSessionDetail)
async def edit_message(
    session_id: str,
    message_id: str,
    payload: MessageUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sess_res = await db.execute(
        select(ChatSession).where(
            ChatSession.id == session_id, ChatSession.user_id == current_user.id
        )
    )
    session = sess_res.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")

    msg_res = await db.execute(
        select(Message).where(Message.id == message_id, Message.session_id == session_id)
    )
    msg = msg_res.scalar_one_or_none()
    if not msg:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")

    msg.content = payload.content.strip()
    session.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return await get_chat(session_id, current_user=current_user, db=db)


@router.delete("/{session_id}/messages/{message_id}", response_model=ChatSessionDetail)
async def delete_message(
    session_id: str,
    message_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sess_res = await db.execute(
        select(ChatSession).where(
            ChatSession.id == session_id, ChatSession.user_id == current_user.id
        )
    )
    session = sess_res.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")

    msg_res = await db.execute(
        select(Message).where(Message.id == message_id, Message.session_id == session_id)
    )
    msg = msg_res.scalar_one_or_none()
    if not msg:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")

    await db.delete(msg)
    session.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return await get_chat(session_id, current_user=current_user, db=db)


@router.post("/{session_id}/messages/{message_id}/rewind", response_model=ChatSessionDetail)
async def rewind_to_message(
    session_id: str,
    message_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sess_res = await db.execute(
        select(ChatSession)
        .options(selectinload(ChatSession.messages))
        .where(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
    )
    session = sess_res.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")

    ordered = sorted(
        list(session.messages or []),
        key=lambda m: (m.created_at, m.sequence_index, m.id),
    )
    target_idx = next((i for i, m in enumerate(ordered) if m.id == message_id), None)
    if target_idx is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")

    to_delete_ids = [m.id for m in ordered[target_idx + 1 :]]
    if to_delete_ids:
        await db.execute(delete(Message).where(Message.id.in_(to_delete_ids)))
    session.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return await get_chat(session_id, current_user=current_user, db=db)


@router.post(
    "/{session_id}/messages/{message_id}/branch",
    response_model=ChatSessionDetail,
    status_code=status.HTTP_201_CREATED,
)
async def branch_chat_from_message(
    session_id: str,
    message_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sess_res = await db.execute(
        select(ChatSession)
        .options(selectinload(ChatSession.messages))
        .where(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
    )
    session = sess_res.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")

    active_ordered = sorted(
        _active_messages(list(session.messages or [])),
        key=lambda m: (m.created_at, m.sequence_index, m.id),
    )
    target_idx = next((i for i, m in enumerate(active_ordered) if m.id == message_id), None)
    if target_idx is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")

    branch_title = session.title
    if not branch_title.endswith("(Branch)"):
        branch_title = f"{branch_title[:148]} (Branch)"

    new_session = ChatSession(
        user_id=current_user.id,
        mode=session.mode,
        narrative_mode=session.narrative_mode,
        character_id=session.character_id,
        story_id=session.story_id,
        user_persona_id=session.user_persona_id,
        user_role_id=session.user_role_id,
        title=branch_title,
        greeting_index=session.greeting_index,
        current_chapter_index=session.current_chapter_index,
        cast_assignments=dict(session.cast_assignments or {}),
        rolling_summary=session.rolling_summary or "",
    )
    db.add(new_session)
    await db.flush()

    turn_map: dict[str, str] = {}
    for m in active_ordered[: target_idx + 1]:
        mapped_turn = turn_map.setdefault(m.turn_group_id, str(uuid.uuid4()))
        db.add(
            Message(
                session_id=new_session.id,
                turn_group_id=mapped_turn,
                sequence_index=m.sequence_index,
                variant_index=0,
                is_active=True,
                sender_type=m.sender_type,
                message_type=m.message_type,
                speaker_name=m.speaker_name,
                role_id=m.role_id,
                character_bot_id=m.character_bot_id,
                content=m.content,
                created_at=m.created_at,
            )
        )

    mem_res = await db.execute(
        select(RagChunk).where(
            RagChunk.namespace == "session_memory", RagChunk.session_id == session.id
        )
    )
    for chunk in mem_res.scalars().all():
        db.add(
            RagChunk(
                namespace="session_memory",
                session_id=new_session.id,
                chunk_type=chunk.chunk_type,
                title=chunk.title,
                content=chunk.content,
                embedding=chunk.embedding,
                keywords=chunk.keywords,
                importance=chunk.importance,
            )
        )

    await db.commit()
    return await get_chat(new_session.id, current_user=current_user, db=db)


@router.delete("/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_chat(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(ChatSession).where(
            ChatSession.id == session_id, ChatSession.user_id == current_user.id
        )
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")

    await db.execute(
        delete(RagChunk).where(
            RagChunk.namespace == "session_memory", RagChunk.session_id == session.id
        )
    )
    await db.delete(session)
    await db.commit()


# --- RAG Memory Inspector, Pinning & Manual Consolidation ---


@router.get("/{session_id}/memory", response_model=SessionMemoryOverview)
async def get_session_memory(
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

    mem_res = await db.execute(
        select(RagChunk)
        .where(RagChunk.namespace == "session_memory", RagChunk.session_id == session.id)
        .order_by(RagChunk.created_at.desc())
    )
    memories = list(mem_res.scalars().all())

    story_chunks_count = 0
    if session.story_id:
        sc_res = await db.execute(
            select(func.count(RagChunk.id)).where(
                RagChunk.namespace == "story_knowledge", RagChunk.story_id == session.story_id
            )
        )
        story_chunks_count = int(sc_res.scalar() or 0)

    char_ids: list[str] = []
    if session.character_id:
        char_ids.append(session.character_id)
    for bid in (session.cast_assignments or {}).values():
        if bid and bid not in char_ids:
            char_ids.append(bid)

    character_chunks_count = 0
    if char_ids:
        cc_res = await db.execute(
            select(func.count(RagChunk.id)).where(
                RagChunk.namespace == "character_knowledge",
                RagChunk.character_id.in_(char_ids),
            )
        )
        character_chunks_count = int(cc_res.scalar() or 0)

    return SessionMemoryOverview(
        session_id=session.id,
        rolling_summary=session.rolling_summary or "",
        story_chunks_count=story_chunks_count,
        character_chunks_count=character_chunks_count,
        session_memories=[MemoryChunkOut.model_validate(m) for m in memories],
    )


@router.post("/{session_id}/memory", response_model=MemoryChunkOut, status_code=status.HTTP_201_CREATED)
async def pin_session_memory(
    session_id: str,
    payload: PinMemoryRequest,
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

    chunk = await add_session_memory(
        db=db,
        session_id=session.id,
        title=payload.title.strip(),
        content=payload.content.strip(),
        chunk_type="pinned_note",
    )
    await db.commit()
    await db.refresh(chunk)
    return MemoryChunkOut.model_validate(chunk)


@router.post("/{session_id}/memory/consolidate", response_model=MemoryChunkOut)
async def trigger_memory_consolidation(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(ChatSession)
        .options(selectinload(ChatSession.messages))
        .where(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
    )
    session = res.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")

    chunk = await consolidate_session_memory(db, session, list(session.messages), force=True)
    if chunk is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Exchange a couple of messages first before consolidating storyline memory.",
        )
    await db.commit()
    await db.refresh(chunk)
    return MemoryChunkOut.model_validate(chunk)


@router.delete("/{session_id}/memory/{chunk_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session_memory(
    session_id: str,
    chunk_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(ChatSession).where(
            ChatSession.id == session_id, ChatSession.user_id == current_user.id
        )
    )
    if not res.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")

    await db.execute(
        delete(RagChunk).where(
            RagChunk.id == chunk_id,
            RagChunk.session_id == session_id,
            RagChunk.namespace == "session_memory",
        )
    )
    await db.commit()
