import hashlib
import math
import re
import time
from typing import Optional

import httpx

_embed_cooldown_until: float = 0.0
_EMBED_COOLDOWN_SECONDS = 600.0
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models.character import CharacterBot
from app.models.chat import ChatSession, Message
from app.models.rag import RagChunk
from app.models.story import Story
from app.services.llm_router import generate_raw_text

LOCAL_DIM = 128
STOPWORDS = {
    "the", "and", "for", "that", "with", "this", "from", "have", "your", "into",
    "they", "them", "were", "been", "what", "when", "where", "which", "about",
    "there", "their", "would", "could", "should", "just", "then", "than", "also",
    "over", "such", "only", "very", "some", "more", "most", "much", "here", "will",
}


def chunk_text(text: str, max_chars: int = 900, overlap: int = 140) -> list[str]:
    clean = re.sub(r"\n{3,}", "\n\n", (text or "").strip())
    if not clean:
        return []
    if len(clean) <= max_chars:
        return [clean]

    paragraphs = [p.strip() for p in clean.split("\n\n") if p.strip()]
    chunks: list[str] = []
    current = ""

    for para in paragraphs:
        if len(para) > max_chars:
            # Split long paragraph by sentences
            sentences = re.split(r"(?<=[.!?])\s+", para)
            for sent in sentences:
                if len(current) + len(sent) + 1 > max_chars and current:
                    chunks.append(current.strip())
                    tail = current[-overlap:].strip() if overlap > 0 else ""
                    current = (tail + " " + sent).strip()
                else:
                    current = (current + " " + sent).strip()
        elif len(current) + len(para) + 2 > max_chars and current:
            chunks.append(current.strip())
            tail = current[-overlap:].strip() if overlap > 0 else ""
            current = (tail + "\n\n" + para).strip()
        else:
            current = f"{current}\n\n{para}".strip() if current else para

    if current.strip():
        chunks.append(current.strip())

    return chunks[:80]


def _tokenize(text: str) -> list[str]:
    return [
        tok
        for tok in re.findall(r"[a-z0-9]{3,}", text.lower())
        if tok not in STOPWORDS
    ]


def _local_hash_embedding(text: str) -> list[float]:
    """Deterministic lightweight 128-d normalized vector for offline/demo/fallback RAG."""
    vec = [0.0] * LOCAL_DIM
    tokens = _tokenize(text)
    if not tokens:
        return vec

    for tok in tokens:
        # Word feature
        digest = hashlib.blake2b(tok.encode("utf-8"), digest_size=8).digest()
        idx = int.from_bytes(digest[:4], "little") % LOCAL_DIM
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[idx] += sign * 1.5

        # Character 3-grams for fuzzy matching (e.g. "masquerade" / "masquerades")
        if len(tok) >= 4:
            for i in range(len(tok) - 2):
                gram = tok[i : i + 3]
                gd = hashlib.blake2b(gram.encode("utf-8"), digest_size=4).digest()
                gidx = int.from_bytes(gd[:2], "little") % LOCAL_DIM
                gsign = 1.0 if (gd[2] & 1) == 0 else -1.0
                vec[gidx] += gsign * 0.4

    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [round(v / norm, 5) for v in vec]
    return vec


async def embed_text(text: str) -> tuple[list[float], str]:
    """Uses Gemini Embeddings API (free tier) when configured, falling back to local hash vectors."""
    global _embed_cooldown_until
    settings = get_settings()
    provider = settings.llm_provider.lower().strip()
    if (
        provider in ("auto", "gemini")
        and settings.gemini_api_key.strip()
        and time.monotonic() >= _embed_cooldown_until
    ):
        model = settings.gemini_embedding_model
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:embedContent"
        payload = {
            "model": f"models/{model}",
            "content": {"parts": [{"text": text[:6000]}]},
            "outputDimensionality": 256,
        }
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(
                    url,
                    headers={
                        "x-goog-api-key": settings.gemini_api_key.strip(),
                        "Content-Type": "application/json",
                    },
                    json=payload,
                )
                resp.raise_for_status()
                values = resp.json().get("embedding", {}).get("values")
                if isinstance(values, list) and values:
                    return [round(float(x), 5) for x in values], model
        except Exception:
            _embed_cooldown_until = time.monotonic() + _EMBED_COOLDOWN_SECONDS

    return _local_hash_embedding(text), "local-hash"


def _cosine_sim(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return dot / (na * nb)


def _lexical_score(query_tokens: set[str], content: str) -> float:
    if not query_tokens:
        return 0.0
    doc_tokens = set(_tokenize(content))
    if not doc_tokens:
        return 0.0
    overlap = len(query_tokens & doc_tokens)
    return overlap / math.sqrt(len(query_tokens) * min(len(doc_tokens), 40))


async def index_character_knowledge(db: AsyncSession, bot: CharacterBot) -> int:
    """Re-indexes a character bot's backstory, deep definition, and lorebook into RAG."""
    await db.execute(
        delete(RagChunk).where(
            RagChunk.namespace == "character_knowledge",
            RagChunk.character_id == bot.id,
        )
    )

    items: list[tuple[str, str, str]] = []  # (chunk_type, title, content)
    if bot.backstory:
        for i, c in enumerate(chunk_text(bot.backstory, max_chars=800)):
            items.append(("backstory", f"{bot.name} Backstory #{i + 1}", c))
    if bot.character_definition:
        for i, c in enumerate(chunk_text(bot.character_definition, max_chars=800)):
            items.append(("definition", f"{bot.name} Definition #{i + 1}", c))
    for entry in (bot.lorebook_entries or []):
        content = str(entry.get("content", "")).strip()
        if content:
            title = str(entry.get("title") or "Lorebook Entry").strip()
            kws = ", ".join(str(k) for k in (entry.get("keywords") or []))
            full = f"{title} ({kws}): {content}" if kws else f"{title}: {content}"
            items.append(("lorebook", title[:180], full))

    for idx, (ctype, title, content) in enumerate(items[:40]):
        vec, model_name = await embed_text(content)
        db.add(
            RagChunk(
                namespace="character_knowledge",
                chunk_type=ctype,
                title=title,
                character_id=bot.id,
                chunk_index=idx,
                content=content,
                embedding=vec,
                embedding_model=model_name,
            )
        )

    return len(items[:40])


async def index_story_knowledge(db: AsyncSession, story: Story) -> int:
    """Re-indexes a story's world lore, synopsis, plot beats, and chapters into RAG."""
    await db.execute(
        delete(RagChunk).where(
            RagChunk.namespace == "story_knowledge",
            RagChunk.story_id == story.id,
        )
    )

    items: list[tuple[Optional[str], str, str, str]] = []  # (chapter_id, type, title, text)
    if story.world_lore:
        for i, c in enumerate(chunk_text(story.world_lore, max_chars=850)):
            items.append((None, "lore", f"World Lore #{i + 1}", c))
    if story.synopsis:
        items.append((None, "synopsis", "Story Synopsis", story.synopsis.strip()))

    for ch in (story.chapters or []):
        if ch.extracted_plot_beats:
            beats_text = f"Chapter {ch.chapter_number} ({ch.title}) Plot Beats:\n" + "\n".join(
                f"- {b}" for b in ch.extracted_plot_beats
            )
            items.append((ch.id, "plot_beat", f"Ch {ch.chapter_number} Beats", beats_text))
        if ch.content_text:
            for i, c in enumerate(chunk_text(ch.content_text, max_chars=950, overlap=150)):
                items.append(
                    (
                        ch.id,
                        "chapter",
                        f"Ch {ch.chapter_number}: {ch.title} (Part {i + 1})",
                        c,
                    )
                )

    # Cap total chunks per story so very long imported novels index quickly on free tier
    indexed = items[:100]
    for idx, (ch_id, ctype, title, content) in enumerate(indexed):
        vec, model_name = await embed_text(content)
        db.add(
            RagChunk(
                namespace="story_knowledge",
                chunk_type=ctype,
                title=title[:200],
                story_id=story.id,
                chapter_id=ch_id,
                chunk_index=idx,
                content=content,
                embedding=vec,
                embedding_model=model_name,
            )
        )

    return len(indexed)


async def add_session_memory(
    db: AsyncSession,
    session_id: str,
    title: str,
    content: str,
    chunk_type: str = "rolling_summary",
) -> RagChunk:
    existing_res = await db.execute(
        select(RagChunk.chunk_index)
        .where(RagChunk.namespace == "session_memory", RagChunk.session_id == session_id)
        .order_by(RagChunk.chunk_index.desc())
        .limit(1)
    )
    last_idx = existing_res.scalar_one_or_none()
    next_idx = (last_idx + 1) if last_idx is not None else 0

    vec, model_name = await embed_text(content)
    chunk = RagChunk(
        namespace="session_memory",
        chunk_type=chunk_type,
        title=title[:200],
        session_id=session_id,
        chunk_index=next_idx,
        content=content.strip(),
        embedding=vec,
        embedding_model=model_name,
    )
    db.add(chunk)
    return chunk


async def retrieve_relevant_chunks(
    db: AsyncSession,
    query: str,
    *,
    namespace: str,
    story_id: Optional[str] = None,
    character_ids: Optional[list[str]] = None,
    session_id: Optional[str] = None,
    top_k: int = 4,
) -> list[RagChunk]:
    stmt = select(RagChunk).where(RagChunk.namespace == namespace)
    if story_id:
        stmt = stmt.where(RagChunk.story_id == story_id)
    if character_ids is not None:
        if not character_ids:
            return []
        stmt = stmt.where(RagChunk.character_id.in_(character_ids))
    if session_id:
        stmt = stmt.where(RagChunk.session_id == session_id)

    res = await db.execute(stmt.limit(200))
    candidates = list(res.scalars().all())
    if not candidates:
        return []

    query_tokens = set(_tokenize(query))
    has_gemini_vecs = any(c.embedding_model != "local-hash" for c in candidates)
    query_vec, query_model = (
        await embed_text(query) if has_gemini_vecs else (_local_hash_embedding(query), "local-hash")
    )
    local_q_vec = _local_hash_embedding(query)

    scored: list[tuple[float, RagChunk]] = []
    for chunk in candidates:
        lex = _lexical_score(query_tokens, f"{chunk.title} {chunk.content}")
        if chunk.embedding and chunk.embedding_model == query_model and len(chunk.embedding) == len(query_vec):
            sem = _cosine_sim(query_vec, chunk.embedding)
        elif chunk.embedding and chunk.embedding_model == "local-hash" and len(chunk.embedding) == len(local_q_vec):
            sem = _cosine_sim(local_q_vec, chunk.embedding)
        else:
            sem = 0.0

        # Hybrid score combines semantic similarity + lexical match + small boost for pinned memories
        pin_boost = 0.25 if chunk.chunk_type == "pinned_note" else 0.0
        score = (0.65 * sem) + (0.35 * lex) + pin_boost
        scored.append((score, chunk))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [chunk for _score, chunk in scored[:top_k]]


async def consolidate_session_memory(
    db: AsyncSession,
    session: ChatSession,
    messages: list[Message],
    force: bool = False,
) -> Optional[RagChunk]:
    """
    Rolling storyline memory consolidator.
    Every 8 messages (or when force=True), summarizes recent events into a permanent
    RAG memory chunk so long chats and story playthroughs never lose canon continuity.
    """
    if not force and (len(messages) < 8 or len(messages) % 8 != 0):
        return None
    if len(messages) < 3:
        return None

    window = messages[-10:]
    transcript = "\n".join(
        f"{m.speaker_name} ({m.message_type}): {m.content}" for m in window
    )

    system_prompt = (
        "You are the Storyline Continuity Archivist for Fablecast AI. "
        "Summarize the key canon facts, character decisions, relationship shifts, promises, "
        "and plot developments from this scene excerpt in 3-5 crisp bullet points (under 140 words). "
        "Focus strictly on facts that matter for future continuity."
    )
    raw, _provider = await generate_raw_text(
        system_prompt=system_prompt,
        history=[{"role": "user", "content": transcript[:8000]}],
        max_tokens=260,
        temperature=0.3,
    )

    if not raw:
        # Clean deterministic fallback summary
        speakers = list(dict.fromkeys(m.speaker_name for m in window if m.speaker_name))
        snippets = [f"{m.speaker_name}: {m.content[:110]}" for m in window[-3:]]
        raw = f"Scene continuity involving {', '.join(speakers[:4])}. Recent beats: " + " | ".join(snippets)

    turn_label = f"Memory Recap (up to message #{len(messages)})"
    chunk = await add_session_memory(
        db=db,
        session_id=session.id,
        title=turn_label,
        content=raw,
        chunk_type="rolling_summary",
    )
    session.rolling_summary = raw[:2000]
    return chunk
