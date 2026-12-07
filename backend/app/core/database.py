from collections.abc import AsyncGenerator
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import BACKEND_ROOT, get_settings

settings = get_settings()

# Ensure local SQLite data folder exists
(BACKEND_ROOT / "data").mkdir(parents=True, exist_ok=True)
(BACKEND_ROOT / "data" / "uploads").mkdir(parents=True, exist_ok=True)

connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}

engine = create_async_engine(
    settings.database_url,
    echo=False,
    connect_args=connect_args,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session


async def init_db() -> None:
    # Import package so SQLAlchemy registers all model metadata before create_all
    import app.models as _models  # noqa: F401
    assert _models is not None

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

        # Lightweight additive migration for existing local SQLite databases
        if settings.database_url.startswith("sqlite"):
            for table, col_name, col_def in [
                ("users", "plan_tier", "VARCHAR(20) DEFAULT 'free'"),
                ("users", "reward_credits", "INTEGER DEFAULT 0"),
                ("users", "show_nsfw", "BOOLEAN DEFAULT 0"),
                ("users", "default_narrative_mode", "VARCHAR(30) DEFAULT 'split_scene'"),
                ("character_bots", "like_count", "INTEGER DEFAULT 0"),
                ("character_bots", "featured_until", "DATETIME"),
                ("stories", "like_count", "INTEGER DEFAULT 0"),
                ("stories", "featured_until", "DATETIME"),
                ("stories", "book_affiliate_url", "VARCHAR(500) DEFAULT ''"),
                ("chat_sessions", "story_id", "VARCHAR(36)"),
                ("chat_sessions", "user_role_id", "VARCHAR(36)"),
                ("chat_sessions", "current_chapter_index", "INTEGER DEFAULT 0"),
                ("chat_sessions", "published_summary", "TEXT DEFAULT ''"),
                ("chat_sessions", "published_at", "DATETIME"),
                ("chat_sessions", "view_count", "INTEGER DEFAULT 0"),
                ("chat_sessions", "like_count", "INTEGER DEFAULT 0"),
                ("messages", "role_id", "VARCHAR(36)"),
                ("messages", "variant_index", "INTEGER DEFAULT 0"),
                ("messages", "is_active", "BOOLEAN DEFAULT 1"),
            ]:
                cols = await conn.execute(text(f"PRAGMA table_info({table})"))
                existing = {row[1] for row in cols.fetchall()}
                if col_name not in existing:
                    await conn.execute(
                        text(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}")
                    )
