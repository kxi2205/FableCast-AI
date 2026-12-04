import html
import io
import os
import re
import tempfile
from dataclasses import dataclass

from bs4 import BeautifulSoup
from ebooklib import ITEM_DOCUMENT, epub
from pypdf import PdfReader

CHAPTER_HEADING_RE = re.compile(
    r"^(?:chapter|chap\.?|part|prologue|epilogue)\s*(?:[0-9ivxlcdm]+)?(?:\s*[:.\-—]\s*.*)?$",
    flags=re.IGNORECASE,
)


@dataclass
class ParsedChapter:
    title: str
    content_html: str
    content_text: str


@dataclass
class ParsedBook:
    title: str
    chapters: list[ParsedChapter]
    word_count: int


def text_to_tiptap_html(text: str) -> str:
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text.strip()) if p.strip()]
    if not paragraphs:
        return "<p></p>"
    return "".join(
        f"<p>{html.escape(p).replace(chr(10), '<br />')}</p>" for p in paragraphs
    )


def _split_plain_text_into_chapters(raw_text: str, fallback_title: str) -> list[ParsedChapter]:
    normalized = raw_text.replace("\r\n", "\n").replace("\r", "\n").strip()
    if not normalized:
        return []

    lines = normalized.split("\n")
    chapters: list[tuple[str, list[str]]] = []
    current_title = "Chapter 1"
    current_lines: list[str] = []

    for line in lines:
        stripped = line.strip()
        if stripped and len(stripped) <= 90 and CHAPTER_HEADING_RE.match(stripped):
            if any(l.strip() for l in current_lines):
                chapters.append((current_title, current_lines))
                current_lines = []
            current_title = stripped
        else:
            current_lines.append(line)

    if any(l.strip() for l in current_lines):
        chapters.append((current_title, current_lines))

    # If no explicit chapter headings were found and text is very long, split into clean ~2500-word chapters
    if len(chapters) <= 1 and len(normalized) > 14000:
        paragraphs = [p.strip() for p in re.split(r"\n\s*\n", normalized) if p.strip()]
        auto_chapters: list[ParsedChapter] = []
        buf: list[str] = []
        buf_len = 0
        idx = 1
        for p in paragraphs:
            if buf_len + len(p) > 11000 and buf:
                body = "\n\n".join(buf)
                auto_chapters.append(
                    ParsedChapter(
                        title=f"Part {idx}",
                        content_html=text_to_tiptap_html(body),
                        content_text=body,
                    )
                )
                buf = [p]
                buf_len = len(p)
                idx += 1
            else:
                buf.append(p)
                buf_len += len(p)
        if buf:
            body = "\n\n".join(buf)
            auto_chapters.append(
                ParsedChapter(
                    title=f"Part {idx}",
                    content_html=text_to_tiptap_html(body),
                    content_text=body,
                )
            )
        return auto_chapters[:20]

    parsed: list[ParsedChapter] = []
    for idx, (title, ch_lines) in enumerate(chapters[:20], start=1):
        body = "\n".join(ch_lines).strip()
        if not body:
            continue
        parsed.append(
            ParsedChapter(
                title=title or f"Chapter {idx}",
                content_html=text_to_tiptap_html(body),
                content_text=body,
            )
        )

    if not parsed:
        parsed.append(
            ParsedChapter(
                title=fallback_title or "Chapter 1",
                content_html=text_to_tiptap_html(normalized),
                content_text=normalized,
            )
        )
    return parsed


def parse_txt_bytes(data: bytes, filename: str) -> ParsedBook:
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        text = data.decode("latin-1", errors="ignore")

    base_title = os.path.splitext(os.path.basename(filename))[0].replace("_", " ").replace("-", " ").strip()
    chapters = _split_plain_text_into_chapters(text, base_title or "Imported Story")
    total_words = sum(len(c.content_text.split()) for c in chapters)
    return ParsedBook(title=base_title.title() or "Imported Story", chapters=chapters, word_count=total_words)


def parse_pdf_bytes(data: bytes, filename: str) -> ParsedBook:
    reader = PdfReader(io.BytesIO(data))
    pages_text: list[str] = []
    for page in reader.pages[:150]:
        extracted = page.extract_text() or ""
        if extracted.strip():
            pages_text.append(extracted.strip())

    full_text = "\n\n".join(pages_text)
    meta_title = ""
    if reader.metadata and getattr(reader.metadata, "title", None):
        meta_title = str(reader.metadata.title).strip()
    base_title = meta_title or os.path.splitext(os.path.basename(filename))[0].replace("_", " ").replace("-", " ").strip()

    chapters = _split_plain_text_into_chapters(full_text, base_title or "Imported PDF")
    total_words = sum(len(c.content_text.split()) for c in chapters)
    return ParsedBook(title=base_title or "Imported PDF", chapters=chapters, word_count=total_words)


def parse_epub_bytes(data: bytes, filename: str) -> ParsedBook:
    # ebooklib reads reliably from a temp file path on all platforms
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".epub", delete=False) as tf:
            tf.write(data)
            tmp_path = tf.name
        book = epub.read_epub(tmp_path)
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass

    title_meta = book.get_metadata("DC", "title")
    book_title = (
        str(title_meta[0][0]).strip()
        if title_meta and title_meta[0]
        else os.path.splitext(os.path.basename(filename))[0].replace("_", " ").replace("-", " ").strip()
    )

    chapters: list[ParsedChapter] = []
    idx = 1
    for item in book.get_items_of_type(ITEM_DOCUMENT):
        soup = BeautifulSoup(item.get_content(), "html.parser")
        # Remove scripts/styles
        for tag in soup(["script", "style"]):
            tag.decompose()
        heading_tag = soup.find(["h1", "h2", "h3", "title"])
        ch_title = heading_tag.get_text(" ", strip=True)[:120] if heading_tag else f"Chapter {idx}"
        paragraphs = [p.get_text(" ", strip=True) for p in soup.find_all("p") if p.get_text(strip=True)]
        if not paragraphs:
            raw_text = soup.get_text("\n", strip=True)
            paragraphs = [line.strip() for line in raw_text.split("\n") if len(line.strip()) > 20]
        body = "\n\n".join(paragraphs).strip()
        if len(body) < 80:
            continue
        chapters.append(
            ParsedChapter(
                title=ch_title or f"Chapter {idx}",
                content_html=text_to_tiptap_html(body),
                content_text=body,
            )
        )
        idx += 1
        if len(chapters) >= 20:
            break

    total_words = sum(len(c.content_text.split()) for c in chapters)
    return ParsedBook(title=book_title or "Imported EPUB", chapters=chapters, word_count=total_words)


def parse_uploaded_book(data: bytes, filename: str) -> ParsedBook:
    ext = os.path.splitext(filename.lower())[1]
    if ext == ".pdf":
        return parse_pdf_bytes(data, filename)
    if ext == ".epub":
        return parse_epub_bytes(data, filename)
    return parse_txt_bytes(data, filename)
