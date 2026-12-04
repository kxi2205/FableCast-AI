import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import DateTime, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


class RagChunk(Base):
    """
    Scoped RAG knowledge & memory chunks stored in SQLite (pgvector-ready).
    Namespaces:
      - story_knowledge (story_id, chapter_id)
      - character_knowledge (character_id)
      - session_memory (session_id)
    """

    __tablename__ = "rag_chunks"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    namespace: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    chunk_type: Mapped[str] = mapped_column(String(40), default="passage")
    title: Mapped[str] = mapped_column(String(200), default="")

    story_id: Mapped[Optional[str]] = mapped_column(String(36), index=True, nullable=True)
    chapter_id: Mapped[Optional[str]] = mapped_column(String(36), index=True, nullable=True)
    character_id: Mapped[Optional[str]] = mapped_column(String(36), index=True, nullable=True)
    session_id: Mapped[Optional[str]] = mapped_column(String(36), index=True, nullable=True)

    chunk_index: Mapped[int] = mapped_column(Integer, default=0)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[list[float]] = mapped_column(JSON, default=list)
    embedding_model: Mapped[str] = mapped_column(String(60), default="local-hash")

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
