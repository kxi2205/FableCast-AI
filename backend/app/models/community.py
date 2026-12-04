import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


class UserReaction(Base):
    """Unified Likes & Bookmarks across Character Bots, Stories, and Published Playthroughs."""

    __tablename__ = "user_reactions"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "target_type",
            "target_id",
            "reaction_type",
            name="uq_user_reaction_target",
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    target_type: Mapped[str] = mapped_column(
        String(24), index=True, nullable=False
    )  # character | story | playthrough
    target_id: Mapped[str] = mapped_column(String(36), index=True, nullable=False)
    reaction_type: Mapped[str] = mapped_column(
        String(20), index=True, nullable=False
    )  # like | bookmark
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
