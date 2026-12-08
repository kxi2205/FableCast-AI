from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, load_only, selectinload

from app.core.database import get_db
from app.core.security import get_current_user, get_optional_user
from app.models.story import Story, StoryChapter, StoryRole
from app.models.user import User
from app.schemas.character import CreatorSummary
from app.schemas.story import (
    CastScanResult,
    ChapterCreate,
    ChapterOut,
    ChapterUpdate,
    ImportBookResponse,
    PublishReviewOut,
    PublishStoryRequest,
    StoryCardOut,
    StoryCreate,
    StoryDetailOut,
    StoryRoleCreate,
    StoryRoleOut,
    StoryRoleUpdate,
    StoryUpdate,
)
from app.services.book_affiliate import (
    append_amazon_tag,
    build_amazon_search_url,
    detect_published_book_url,
)
from app.services.book_importer import parse_txt_bytes, parse_uploaded_book
from app.services.cast_extractor import (
    match_existing_role,
    scan_chapter_for_cast,
    strip_html_to_text,
)
from app.services.rag_service import index_story_knowledge

router = APIRouter(prefix="/api/stories", tags=["stories"])


def _clean_tags(tags: list[str]) -> list[str]:
    seen: set[str] = set()
    cleaned: list[str] = []
    for t in tags:
        v = t.strip().lower()[:30]
        if v and v not in seen:
            seen.add(v)
            cleaned.append(v)
    return cleaned[:10]


def _is_featured(dt: Optional[datetime]) -> bool:
    if dt is None:
        return False
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt > datetime.now(timezone.utc)


def _resolve_affiliate_url(story: Story) -> str:
    """Only shows an Amazon book link when explicitly set or verified as a published book."""
    return append_amazon_tag(story.book_affiliate_url or "")


def _serialize_card(story: Story) -> StoryCardOut:
    return StoryCardOut(
        id=story.id,
        author_id=story.author_id,
        author=CreatorSummary.model_validate(story.author) if story.author else None,
        title=story.title,
        synopsis=story.synopsis,
        genre=story.genre,
        cover_url=story.cover_url,
        tags=story.tags or [],
        source_type=story.source_type,
        status=story.status,
        play_count=story.play_count,
        like_count=story.like_count or 0,
        is_featured=_is_featured(story.featured_until),
        featured_until=story.featured_until,
        book_affiliate_url=_resolve_affiliate_url(story),
        chapter_count=len(story.chapters or []),
        roles=[StoryRoleOut.model_validate(r) for r in (story.roles or [])],
        created_at=story.created_at,
        updated_at=story.updated_at,
        published_at=story.published_at,
    )


def _serialize_detail(story: Story, viewer: Optional[User]) -> StoryDetailOut:
    base = _serialize_card(story).model_dump()
    return StoryDetailOut(
        **base,
        world_lore=story.world_lore,
        chapters=[ChapterOut.model_validate(c) for c in (story.chapters or [])],
        can_edit=viewer is not None and viewer.id == story.author_id,
    )


async def _load_story(db: AsyncSession, story_id: str) -> Optional[Story]:
    res = await db.execute(
        select(Story)
        .options(
            selectinload(Story.author),
            selectinload(Story.chapters),
            selectinload(Story.roles),
        )
        .where(Story.id == story_id)
        .execution_options(populate_existing=True)
    )
    return res.scalar_one_or_none()


@router.get("/discover", response_model=list[StoryCardOut])
async def discover_stories(
    q: Optional[str] = Query(default=None, max_length=100),
    genre: Optional[str] = Query(default=None, max_length=60),
    sort: str = Query(default="popular", pattern="^(popular|newest)$"),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Story)
        .options(
            joinedload(Story.author),
            selectinload(Story.chapters).load_only(StoryChapter.id, StoryChapter.story_id),
            selectinload(Story.roles),
        )
        .where(Story.status == "published")
    )
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(Story.title.ilike(like), Story.synopsis.ilike(like))
        )
    if sort == "newest":
        stmt = stmt.order_by(Story.published_at.desc(), Story.created_at.desc())
    else:
        stmt = stmt.order_by(Story.play_count.desc(), Story.created_at.desc())

    genre_clean = genre.strip().lower() if genre and genre.strip().lower() != "all" else ""
    fetch_cap = 200 if genre_clean else 50
    res = await db.execute(stmt.limit(fetch_cap))
    rows = list(res.scalars().all())

    if genre_clean:
        rows = [
            s
            for s in rows
            if genre_clean in (s.genre or "").lower()
            or any(genre_clean in t.lower() for t in (s.tags or []))
        ]

    cards = [_serialize_card(s) for s in rows]
    cards.sort(key=lambda c: c.is_featured, reverse=True)
    return cards[:50]


@router.get("/mine", response_model=list[StoryCardOut])
async def my_stories(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(Story)
        .options(
            joinedload(Story.author),
            selectinload(Story.chapters).load_only(StoryChapter.id, StoryChapter.story_id),
            selectinload(Story.roles),
        )
        .where(Story.author_id == current_user.id)
        .order_by(Story.updated_at.desc())
    )
    return [_serialize_card(s) for s in res.scalars().all()]


@router.post("", response_model=StoryDetailOut, status_code=status.HTTP_201_CREATED)
async def create_story(
    payload: StoryCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    story = Story(
        author_id=current_user.id,
        title=payload.title.strip(),
        synopsis=payload.synopsis.strip(),
        genre=payload.genre.strip().lower() or "fantasy",
        cover_url=payload.cover_url.strip(),
        world_lore=payload.world_lore.strip(),
        tags=_clean_tags(payload.tags),
        source_type="original",
        status="draft",
    )
    db.add(story)
    await db.flush()

    # Auto-create Chapter 1 so author lands immediately in the document editor
    db.add(
        StoryChapter(
            story_id=story.id,
            chapter_number=1,
            title="Chapter 1",
            content_html="<p></p>",
            content_text="",
        )
    )
    await db.commit()

    loaded = await _load_story(db, story.id)
    assert loaded is not None
    return _serialize_detail(loaded, current_user)


@router.post("/import", response_model=ImportBookResponse, status_code=status.HTTP_201_CREATED)
async def import_book_or_novel(
    file: Optional[UploadFile] = File(default=None),
    pasted_text: Optional[str] = Form(default=None),
    title: Optional[str] = Form(default=None),
    genre: str = Form(default="fantasy"),
    synopsis: Optional[str] = Form(default=None),
    auto_extract_cast: bool = Form(default=True),
    is_published_book: bool = Form(default=False),
    book_affiliate_url: Optional[str] = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Import a .txt, .pdf, or .epub novel/short story (or pasted text), index into RAG, and extract roles."""
    if file is not None:
        raw_bytes = await file.read()
        if not raw_bytes:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
        if len(raw_bytes) > 12 * 1024 * 1024:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="File exceeds 12MB limit.")
        try:
            parsed = parse_uploaded_book(raw_bytes, file.filename or "imported.txt")
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Could not parse uploaded book: {exc}",
            )
    elif pasted_text and pasted_text.strip():
        parsed = parse_txt_bytes(pasted_text.strip().encode("utf-8"), f"{title or 'Imported Story'}.txt")
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload a .txt/.pdf/.epub file or paste story text.",
        )

    if not parsed.chapters:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No readable story text could be extracted from that input.",
        )

    final_title = (title or parsed.title or "Imported Story").strip()[:160]
    auto_synopsis = (
        synopsis.strip()
        if synopsis and synopsis.strip()
        else parsed.chapters[0].content_text[:320].strip() + "..."
    )

    resolved_book_url = ""
    if book_affiliate_url and book_affiliate_url.strip():
        resolved_book_url = append_amazon_tag(book_affiliate_url.strip())[:500]
    elif is_published_book:
        resolved_book_url = build_amazon_search_url(final_title)[:500]
    else:
        resolved_book_url = (await detect_published_book_url(final_title))[:500]

    story = Story(
        author_id=current_user.id,
        title=final_title,
        synopsis=auto_synopsis,
        genre=(genre or "fantasy").strip().lower()[:60],
        source_type="imported",
        book_affiliate_url=resolved_book_url,
        status="draft",
        tags=["imported", (genre or "fantasy").strip().lower()[:30]],
    )
    db.add(story)
    await db.flush()

    for idx, ch in enumerate(parsed.chapters, start=1):
        db.add(
            StoryChapter(
                story_id=story.id,
                chapter_number=idx,
                title=ch.title[:160],
                content_html=ch.content_html,
                content_text=ch.content_text,
            )
        )
    await db.flush()

    loaded = await _load_story(db, story.id)
    assert loaded is not None

    # Scan opening chapters (up to 3) to extract recastable character roles & plot beats cleanly
    if auto_extract_cast:
        for ch in loaded.chapters[:3]:
            if len(ch.content_text.strip()) >= 25:
                await _apply_chapter_scan(db, loaded, ch)
                await db.flush()
                loaded = await _load_story(db, story.id)
                assert loaded is not None

    chunks_indexed = await index_story_knowledge(db, loaded)
    await db.commit()

    final_story = await _load_story(db, story.id)
    assert final_story is not None
    return ImportBookResponse(
        story=_serialize_detail(final_story, current_user),
        chapters_imported=len(final_story.chapters),
        roles_detected=len(final_story.roles),
        chunks_indexed=chunks_indexed,
        word_count=parsed.word_count,
    )


@router.get("/{story_id}", response_model=StoryDetailOut)
async def get_story(
    story_id: str,
    viewer: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    story = await _load_story(db, story_id)
    if not story:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found.")
    if story.status != "published" and (viewer is None or viewer.id != story.author_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This story is still a draft.")
    return _serialize_detail(story, viewer)


@router.patch("/{story_id}", response_model=StoryDetailOut)
async def update_story(
    story_id: str,
    payload: StoryUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    story = await _load_story(db, story_id)
    if not story:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found.")
    if story.author_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the author can edit this story.")

    updates = payload.model_dump(exclude_unset=True)
    if "tags" in updates and updates["tags"] is not None:
        updates["tags"] = _clean_tags(updates["tags"])
    for k, v in updates.items():
        if isinstance(v, str):
            v = v.strip()
        setattr(story, k, v)
    story.updated_at = datetime.now(timezone.utc)
    await db.commit()

    reloaded = await _load_story(db, story_id)
    assert reloaded is not None
    return _serialize_detail(reloaded, current_user)


@router.delete("/{story_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_story(
    story_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    story = await _load_story(db, story_id)
    if not story:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found.")
    if story.author_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the author can delete this story.")
    await db.delete(story)
    await db.commit()


# --- Chapters ---


@router.post("/{story_id}/chapters", response_model=ChapterOut, status_code=status.HTTP_201_CREATED)
async def add_chapter(
    story_id: str,
    payload: ChapterCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    story = await _load_story(db, story_id)
    if not story or story.author_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found.")

    next_num = (max((c.chapter_number for c in story.chapters), default=0)) + 1
    ch = StoryChapter(
        story_id=story.id,
        chapter_number=next_num,
        title=payload.title.strip() or f"Chapter {next_num}",
        content_html=payload.content_html,
        content_text=strip_html_to_text(payload.content_html),
    )
    db.add(ch)
    story.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(ch)
    return ChapterOut.model_validate(ch)


@router.patch("/{story_id}/chapters/{chapter_id}", response_model=ChapterOut)
async def update_chapter(
    story_id: str,
    chapter_id: str,
    payload: ChapterUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    story = await _load_story(db, story_id)
    if not story or story.author_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found.")

    ch = next((c for c in story.chapters if c.id == chapter_id), None)
    if not ch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found.")

    if payload.title is not None:
        ch.title = payload.title.strip()
    if payload.chapter_number is not None:
        ch.chapter_number = payload.chapter_number
    if payload.content_html is not None:
        ch.content_html = payload.content_html
        ch.content_text = strip_html_to_text(payload.content_html)
    ch.updated_at = datetime.now(timezone.utc)
    story.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(ch)
    return ChapterOut.model_validate(ch)


@router.delete("/{story_id}/chapters/{chapter_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_chapter(
    story_id: str,
    chapter_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    story = await _load_story(db, story_id)
    if not story or story.author_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found.")
    if len(story.chapters) <= 1:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A story must have at least one chapter.")

    ch = next((c for c in story.chapters if c.id == chapter_id), None)
    if not ch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found.")
    await db.delete(ch)
    await db.commit()


# --- Hybrid Incremental Chapter Cast Scan ---


async def _apply_chapter_scan(
    db: AsyncSession, story: Story, chapter: StoryChapter
) -> tuple[int, int, list[str], str]:
    extracted_chars, beats, provider = await scan_chapter_for_cast(
        chapter_title=chapter.title,
        chapter_text=chapter.content_text,
        existing_roles=list(story.roles),
    )

    newly_added = 0
    updated_count = 0
    current_roles = list(story.roles)

    for item in extracted_chars:
        existing = match_existing_role(item["character_name"], item["aliases"], current_roles)
        if existing:
            # Enrich empty fields & merge aliases without overriding author-written notes
            merged_aliases = list(dict.fromkeys((existing.aliases or []) + item["aliases"]))
            if item["character_name"].lower() != existing.character_name.lower():
                if item["character_name"] not in merged_aliases:
                    merged_aliases.append(item["character_name"])
            existing.aliases = merged_aliases[:8]
            if not existing.role_description and item["role_description"]:
                existing.role_description = item["role_description"]
            if not existing.plot_function and item["plot_function"]:
                existing.plot_function = item["plot_function"]
            if not existing.default_personality and item["default_personality"]:
                existing.default_personality = item["default_personality"]
            if not existing.default_backstory and item["default_backstory"]:
                existing.default_backstory = item["default_backstory"]
            updated_count += 1
        else:
            new_role = StoryRole(
                story_id=story.id,
                slot_type=item["slot_type"],
                role_name=item["role_name"],
                character_name=item["character_name"],
                aliases=item["aliases"],
                role_description=item["role_description"],
                plot_function=item["plot_function"],
                default_personality=item["default_personality"],
                default_backstory=item["default_backstory"],
                is_recastable=True,
                source="ai_detected",
                is_confirmed=False,
                sort_order=len(current_roles),
            )
            db.add(new_role)
            current_roles.append(new_role)
            newly_added += 1

    chapter.extracted_plot_beats = beats
    chapter.last_scanned_at = datetime.now(timezone.utc)
    return newly_added, updated_count, beats, provider


@router.post("/{story_id}/chapters/{chapter_id}/scan-cast", response_model=CastScanResult)
async def scan_chapter_cast(
    story_id: str,
    chapter_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    story = await _load_story(db, story_id)
    if not story or story.author_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found.")

    ch = next((c for c in story.chapters if c.id == chapter_id), None)
    if not ch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chapter not found.")

    added, updated, beats, provider = await _apply_chapter_scan(db, story, ch)
    await db.commit()

    refreshed = await _load_story(db, story_id)
    assert refreshed is not None
    return CastScanResult(
        chapter_id=ch.id,
        provider_used=provider,
        newly_added_count=added,
        updated_count=updated,
        plot_beats=beats,
        roles=[StoryRoleOut.model_validate(r) for r in refreshed.roles],
    )


# --- Live Author Cast & Roles Panel CRUD ---


@router.post("/{story_id}/roles", response_model=StoryRoleOut, status_code=status.HTTP_201_CREATED)
async def add_role(
    story_id: str,
    payload: StoryRoleCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    story = await _load_story(db, story_id)
    if not story or story.author_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found.")

    role = StoryRole(
        story_id=story.id,
        slot_type=payload.slot_type,
        role_name=payload.role_name.strip(),
        character_name=payload.character_name.strip(),
        aliases=[a.strip() for a in payload.aliases if a.strip()][:8],
        role_description=payload.role_description.strip(),
        plot_function=payload.plot_function.strip(),
        default_personality=payload.default_personality.strip(),
        default_backstory=payload.default_backstory.strip(),
        is_recastable=payload.is_recastable,
        source="author",
        is_confirmed=payload.is_confirmed,
        sort_order=len(story.roles),
    )
    db.add(role)
    await db.commit()
    await db.refresh(role)
    return StoryRoleOut.model_validate(role)


@router.patch("/{story_id}/roles/{role_id}", response_model=StoryRoleOut)
async def update_role(
    story_id: str,
    role_id: str,
    payload: StoryRoleUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    story = await _load_story(db, story_id)
    if not story or story.author_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found.")

    role = next((r for r in story.roles if r.id == role_id), None)
    if not role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Role not found.")

    for k, v in payload.model_dump(exclude_unset=True).items():
        if isinstance(v, str):
            v = v.strip()
        setattr(role, k, v)
    await db.commit()
    await db.refresh(role)
    return StoryRoleOut.model_validate(role)


@router.delete("/{story_id}/roles/{role_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_role(
    story_id: str,
    role_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    story = await _load_story(db, story_id)
    if not story or story.author_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found.")

    role = next((r for r in story.roles if r.id == role_id), None)
    if not role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Role not found.")
    await db.delete(role)
    await db.commit()


# --- Publish-Time Cast Verification & Publishing ---


@router.post("/{story_id}/prepare-publish", response_model=PublishReviewOut)
async def prepare_publish_review(
    story_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Scans any unscanned or modified chapters so the author can verify the final curated cast list."""
    story = await _load_story(db, story_id)
    if not story or story.author_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found.")

    scanned = 0
    for ch in story.chapters:
        if scanned >= 3:
            break
        needs_scan = ch.last_scanned_at is None or (
            ch.updated_at and ch.last_scanned_at and ch.updated_at > ch.last_scanned_at
        )
        if needs_scan and len(ch.content_text.strip()) >= 25:
            await _apply_chapter_scan(db, story, ch)
            await db.flush()
            story = await _load_story(db, story_id)
            assert story is not None
            scanned += 1

    await db.commit()
    final_story = await _load_story(db, story_id)
    assert final_story is not None
    unconfirmed = sum(1 for r in final_story.roles if not r.is_confirmed)
    return PublishReviewOut(
        story_id=final_story.id,
        chapters_scanned=scanned,
        unconfirmed_count=unconfirmed,
        roles=[StoryRoleOut.model_validate(r) for r in final_story.roles],
    )


@router.post("/{story_id}/publish", response_model=StoryDetailOut)
async def publish_story(
    story_id: str,
    payload: PublishStoryRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    story = await _load_story(db, story_id)
    if not story or story.author_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found.")

    if payload.roles is not None:
        role_map = {r.id: r for r in story.roles}
        for item in payload.roles:
            role = role_map.get(item.id)
            if not role:
                continue
            if not item.keep:
                await db.delete(role)
            else:
                role.slot_type = item.slot_type
                role.role_name = item.role_name.strip()
                role.character_name = item.character_name.strip()
                role.role_description = item.role_description.strip()
                role.default_personality = item.default_personality.strip()
                role.is_recastable = item.is_recastable
                role.is_confirmed = True
    else:
        for r in story.roles:
            r.is_confirmed = True

    story.status = "published"
    story.published_at = story.published_at or datetime.now(timezone.utc)
    story.updated_at = datetime.now(timezone.utc)
    await db.flush()

    refreshed_for_rag = await _load_story(db, story_id)
    assert refreshed_for_rag is not None
    await index_story_knowledge(db, refreshed_for_rag)
    await db.commit()

    refreshed = await _load_story(db, story_id)
    assert refreshed is not None
    return _serialize_detail(refreshed, current_user)
