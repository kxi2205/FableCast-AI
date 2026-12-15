from collections.abc import AsyncGenerator
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import BACKEND_ROOT, get_settings

settings = get_settings()

# Ensure local SQLite data folder exists
(BACKEND_ROOT / "data").mkdir(parents=True, exist_ok=True)
(BACKEND_ROOT / "data" / "uploads").mkdir(parents=True, exist_ok=True)


def _prepare_async_db(raw_url: str) -> tuple[str, dict]:
    """Normalize SQLite or hosted PostgreSQL URLs (Neon, Supabase, Render) for async SQLAlchemy."""
    url = raw_url.strip()
    if url.startswith("sqlite"):
        return url, {"check_same_thread": False}

    # Normalize postgres:// or postgresql:// -> postgresql+asyncpg://
    if url.startswith("postgres://"):
        url = "postgresql+asyncpg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://") and "+asyncpg" not in url:
        url = "postgresql+asyncpg://" + url[len("postgresql://") :]

    # asyncpg rejects sslmode/channel_binding query args; pass ssl via connect_args instead
    parts = urlsplit(url)
    query_pairs = parse_qsl(parts.query, keep_blank_values=True)
    need_ssl = False
    filtered_pairs: list[tuple[str, str]] = []
    for k, v in query_pairs:
        kl = k.lower()
        if kl == "sslmode":
            if v.lower() not in ("disable", "allow"):
                need_ssl = True
            continue
        if kl == "channel_binding":
            continue
        filtered_pairs.append((k, v))

    clean_url = urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(filtered_pairs), parts.fragment))
    connect_args: dict = {"ssl": "require"} if need_ssl else {}
    return clean_url, connect_args


db_url, connect_args = _prepare_async_db(settings.database_url)
is_sqlite = db_url.startswith("sqlite")

engine = create_async_engine(
    db_url,
    echo=False,
    connect_args=connect_args,
    pool_pre_ping=not is_sqlite,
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
                ("chat_sessions", "affinity_score", "INTEGER DEFAULT 15"),
                ("chat_sessions", "suggested_choices", "JSON DEFAULT '[]'"),
                ("chat_sessions", "unlocked_secrets", "JSON DEFAULT '{}'"),
                ("chat_sessions", "trope_id", "VARCHAR(60) DEFAULT ''"),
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
        else:
            # Safe additive migrations for hosted PostgreSQL (Neon / Supabase / Render)
            for stmt in [
                "ALTER TABLE chat_sessions ADD COLUMN IF NOT EXISTS affinity_score INTEGER DEFAULT 15",
                "ALTER TABLE chat_sessions ADD COLUMN IF NOT EXISTS suggested_choices JSONB DEFAULT '[]'::jsonb",
                "ALTER TABLE chat_sessions ADD COLUMN IF NOT EXISTS unlocked_secrets JSONB DEFAULT '{}'::jsonb",
                "ALTER TABLE chat_sessions ADD COLUMN IF NOT EXISTS trope_id VARCHAR(60) DEFAULT ''",
            ]:
                await conn.execute(text(stmt))
