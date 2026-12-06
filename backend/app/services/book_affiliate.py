import re
from urllib.parse import parse_qsl, quote_plus, urlencode, urlparse, urlunparse

import httpx

from app.core.config import get_settings

_GENERIC_TITLES = {
    "imported story",
    "untitled",
    "untitled story",
    "draft",
    "report",
    "document",
    "story",
    "novel",
    "book",
    "chapter 1",
    "test",
}


def _normalize_title(text: str) -> str:
    cleaned = re.sub(r"[^a-z0-9\s]+", " ", (text or "").lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def append_amazon_tag(url: str) -> str:
    """Appends the configured AMAZON_ASSOCIATE_TAG to Amazon URLs cleanly."""
    clean = (url or "").strip()
    if not clean:
        return ""
    if not (clean.startswith("http://") or clean.startswith("https://")):
        return ""
    tag = get_settings().amazon_associate_tag.strip()
    if not tag:
        return clean
    parsed = urlparse(clean)
    if "amazon." not in (parsed.netloc or "").lower():
        return clean
    params = dict(parse_qsl(parsed.query, keep_blank_values=True))
    if "tag" not in params:
        params["tag"] = tag
    return urlunparse(parsed._replace(query=urlencode(params)))


def build_amazon_search_url(title: str, author: str = "") -> str:
    """Builds an Amazon book search link with optional Associate Tag."""
    query_parts = [title.strip()]
    if author.strip():
        query_parts.append(author.strip())
    query_parts.append("book")
    q = quote_plus(" ".join(p for p in query_parts if p))
    tag = get_settings().amazon_associate_tag.strip()
    return f"https://www.amazon.com/s?k={q}" + (f"&tag={quote_plus(tag)}" if tag else "")


async def detect_published_book_url(title: str) -> str:
    """
    Verifies whether an imported title matches a real published book via Open Library's
    free catalog API. Returns an Amazon search URL only on a high-confidence match,
    preventing false Amazon cards on personal drafts, fanfic, or random PDFs.
    """
    norm_target = _normalize_title(title)
    if len(norm_target) < 4 or norm_target in _GENERIC_TITLES:
        return ""
    if norm_target.startswith("chapter "):
        return ""

    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            res = await client.get(
                "https://openlibrary.org/search.json",
                params={"title": title.strip(), "limit": 5},
                headers={"User-Agent": "FablecastAI/1.0"},
            )
            if res.status_code != 200:
                return ""
            docs = res.json().get("docs") or []
    except Exception:
        return ""

    for doc in docs:
        doc_title = _normalize_title(str(doc.get("title") or ""))
        authors = doc.get("author_name") or []
        edition_count = int(doc.get("edition_count") or 0)
        has_isbn = bool(doc.get("isbn"))
        if not doc_title or not authors:
            continue
        # Require exact normalized title match and real publishing metadata
        if doc_title == norm_target and (has_isbn or edition_count >= 2):
            return build_amazon_search_url(str(doc.get("title") or title), str(authors[0]))

    return ""
