import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


class Story(Base):
    __tablename__ = "stories"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    author_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )

    title: Mapped[str] = mapped_column(String(160), index=True, nullable=False)
    synopsis: Mapped[str] = mapped_column(Text, default="")
    genre: Mapped[str] = mapped_column(String(60), default="fantasy", index=True)
    cover_url: Mapped[str] = mapped_column(String(500), default="")
    world_lore: Mapped[str] = mapped_column(Text, default="")
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)

    source_type: Mapped[str] = mapped_column(String(20), default="original")  # original | imported
    status: Mapped[str] = mapped_column(String(20), default="draft", index=True)  # draft | published
    play_count: Mapped[int] = mapped_column(Integer, default=0)
    like_count: Mapped[int] = mapped_column(Integer, default=0)
    featured_until: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    book_affiliate_url: Mapped[str] = mapped_column(String(500), default="")

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )
    published_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    author = relationship("User")
    chapters: Mapped[list["StoryChapter"]] = relationship(
        back_populates="story",
        cascade="all, delete-orphan",
        order_by="StoryChapter.chapter_number",
    )
    roles: Mapped[list["StoryRole"]] = relationship(
        back_populates="story",
        cascade="all, delete-orphan",
        order_by="StoryRole.sort_order, StoryRole.created_at",
    )


class StoryChapter(Base):
    __tablename__ = "story_chapters"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    story_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("stories.id", ondelete="CASCADE"), index=True, nullable=False
    )

    chapter_number: Mapped[int] = mapped_column(Integer, default=1)
    title: Mapped[str] = mapped_column(String(160), default="Chapter 1")
    content_html: Mapped[str] = mapped_column(Text, default="")
    content_text: Mapped[str] = mapped_column(Text, default="")
    extracted_plot_beats: Mapped[list[str]] = mapped_column(JSON, default=list)
    last_scanned_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )

    story: Mapped["Story"] = relationship(back_populates="chapters")


class StoryRole(Base):
    __tablename__ = "story_roles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    story_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("stories.id", ondelete="CASCADE"), index=True, nullable=False
    )

    slot_type: Mapped[str] = mapped_column(
        String(30), default="supporting"
    )  # male_lead | female_lead | supporting | antagonist | custom
    role_name: Mapped[str] = mapped_column(String(80), default="Supporting Character")
    character_name: Mapped[str] = mapped_column(String(80), nullable=False)
    aliases: Mapped[list[str]] = mapped_column(JSON, default=list)
    role_description: Mapped[str] = mapped_column(Text, default="")
    plot_function: Mapped[str] = mapped_column(Text, default="")
    default_personality: Mapped[str] = mapped_column(Text, default="")
    default_backstory: Mapped[str] = mapped_column(Text, default="")

    is_recastable: Mapped[bool] = mapped_column(Boolean, default=True)
    source: Mapped[str] = mapped_column(String(20), default="author")  # author | ai_detected
    is_confirmed: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    story: Mapped["Story"] = relationship(back_populates="roles")
