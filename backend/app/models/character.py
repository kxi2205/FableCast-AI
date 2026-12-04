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


class CharacterBot(Base):
    __tablename__ = "character_bots"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    creator_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )

    # Basic Profile (Character.ai + CCv2 aligned)
    name: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    tagline: Mapped[str] = mapped_column(String(120), default="")
    avatar_url: Mapped[str] = mapped_column(String(500), default="")
    short_description: Mapped[str] = mapped_column(Text, default="")
    greeting: Mapped[str] = mapped_column(Text, nullable=False)
    alternate_greetings: Mapped[list[str]] = mapped_column(JSON, default=list)

    # Deep Personality & Behavior (Advanced / CCv2)
    personality_traits: Mapped[str] = mapped_column(Text, default="")
    backstory: Mapped[str] = mapped_column(Text, default="")
    appearance: Mapped[str] = mapped_column(Text, default="")
    scenario: Mapped[str] = mapped_column(Text, default="")
    speaking_style: Mapped[str] = mapped_column(Text, default="")
    example_dialogues: Mapped[str] = mapped_column(Text, default="")
    character_definition: Mapped[str] = mapped_column(Text, default="")
    system_rules: Mapped[str] = mapped_column(Text, default="")
    lorebook_entries: Mapped[list[dict]] = mapped_column(JSON, default=list)

    # Discovery, Privacy & Story Casting Permissions
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)
    content_rating: Mapped[str] = mapped_column(String(20), default="everyone")  # everyone | teen | mature
    visibility: Mapped[str] = mapped_column(String(20), default="public", index=True)  # public | unlisted | private
    definition_public: Mapped[bool] = mapped_column(Boolean, default=False)
    allow_story_casting: Mapped[bool] = mapped_column(Boolean, default=True)

    # Engagement counters & creator boosts
    chat_count: Mapped[int] = mapped_column(Integer, default=0)
    cast_count: Mapped[int] = mapped_column(Integer, default=0)
    like_count: Mapped[int] = mapped_column(Integer, default=0)
    featured_until: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )

    creator: Mapped["User"] = relationship(back_populates="characters")
    chat_sessions: Mapped[list["ChatSession"]] = relationship(back_populates="character")
