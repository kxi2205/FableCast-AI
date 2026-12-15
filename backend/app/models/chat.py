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


class ChatSession(Base):
    __tablename__ = "chat_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )

    # Unified session model ready for Phase 2 Story Playthroughs
    mode: Mapped[str] = mapped_column(String(30), default="character_chat")  # character_chat | story_playthrough
    narrative_mode: Mapped[str] = mapped_column(
        String(30), default="split_scene"
    )  # split_scene | user_led_plot | classic_rp

    character_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("character_bots.id", ondelete="SET NULL"), index=True, nullable=True
    )
    story_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("stories.id", ondelete="SET NULL"), index=True, nullable=True
    )
    user_persona_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("user_personas.id", ondelete="SET NULL"), nullable=True
    )
    user_role_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)

    title: Mapped[str] = mapped_column(String(160), default="New Chat")
    greeting_index: Mapped[int] = mapped_column(Integer, default=0)
    current_chapter_index: Mapped[int] = mapped_column(Integer, default=0)
    affinity_score: Mapped[int] = mapped_column(Integer, default=15)
    suggested_choices: Mapped[list] = mapped_column(JSON, default=list)
    unlocked_secrets: Mapped[dict] = mapped_column(JSON, default=dict)
    trope_id: Mapped[str] = mapped_column(String(60), default="")
    cast_assignments: Mapped[dict] = mapped_column(JSON, default=dict)
    rolling_summary: Mapped[str] = mapped_column(Text, default="")

    is_published: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    published_title: Mapped[str] = mapped_column(String(160), default="")
    published_summary: Mapped[str] = mapped_column(Text, default="")
    published_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    view_count: Mapped[int] = mapped_column(Integer, default=0)
    like_count: Mapped[int] = mapped_column(Integer, default=0)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )

    user: Mapped["User"] = relationship(back_populates="chat_sessions")
    character: Mapped[Optional["CharacterBot"]] = relationship(back_populates="chat_sessions")
    story = relationship("Story")
    messages: Mapped[list["Message"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="Message.created_at, Message.sequence_index",
    )


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    session_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("chat_sessions.id", ondelete="CASCADE"), index=True, nullable=False
    )

    # Groups multiple bubbles emitted in a single turn (e.g., Speech Bubble -> Plot/Action Bubble)
    turn_group_id: Mapped[str] = mapped_column(String(36), index=True, default=_uuid)
    sequence_index: Mapped[int] = mapped_column(Integer, default=0)
    variant_index: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    sender_type: Mapped[str] = mapped_column(String(20), nullable=False)  # user | character | narrator | system
    message_type: Mapped[str] = mapped_column(String(20), default="speech")  # speech | narration | classic_rp | system
    speaker_name: Mapped[str] = mapped_column(String(80), default="")
    role_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    character_bot_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    session: Mapped["ChatSession"] = relationship(back_populates="messages")
