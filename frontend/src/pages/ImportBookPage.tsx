import {
  BookOpen,
  BookUp,
  CheckCircle2,
  Clapperboard,
  Database,
  Edit3,
  FileText,
  Upload,
  Users,
} from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CosmicSelect } from "../components/CosmicSelect";
import { InfoTooltip } from "../components/InfoTooltip";
import { api } from "../lib/api";
import type { ImportBookResponse } from "../types";

const GENRE_OPTIONS = [
  { value: "fantasy", label: "Fantasy" },
  { value: "sci-fi", label: "Sci-Fi" },
  { value: "romance", label: "Romance" },
  { value: "mystery", label: "Mystery" },
  { value: "thriller", label: "Thriller" },
  { value: "historical", label: "Historical" },
  { value: "drama", label: "Drama" },
  { value: "classic", label: "Classic Literature" },
  { value: "dark-fantasy", label: "Dark Fantasy" },
  { value: "adventure", label: "Adventure" },
  { value: "horror", label: "Horror" },
  { value: "mythology", label: "Mythology" },
];

export function ImportBookPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<"file" | "paste">("file");
  const [file, setFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState("");
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState("fantasy");
  const [synopsis, setSynopsis] = useState("");
  const [autoExtractCast, setAutoExtractCast] = useState(true);
  const [isPublishedBook, setIsPublishedBook] = useState(false);
  const [bookAffiliateUrl, setBookAffiliateUrl] = useState("");

  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportBookResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === "file" && !file) {
      setError("Please select a .txt, .pdf, or .epub file.");
      return;
    }
    if (tab === "paste" && !pastedText.trim()) {
      setError("Please paste the story or novel text.");
      return;
    }

    setImporting(true);
    setError("");
    try {
      const res = await api.importBook({
        file: tab === "file" ? file : null,
        pastedText: tab === "paste" ? pastedText : undefined,
        title: title.trim() || undefined,
        genre,
        synopsis: synopsis.trim() || undefined,
        autoExtractCast,
        isPublishedBook,
        bookAffiliateUrl: isPublishedBook ? bookAffiliateUrl.trim() || undefined : undefined,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to import book.");
    } finally {
      setImporting(false);
    }
  };

  if (result) {
    return (
      <div className="mx-auto flex h-full w-full max-w-[1600px] flex-col gap-4 overflow-hidden px-4 py-4 sm:px-7">
        {/* Compact Top Summary Banner */}
        <div className="cosmic-card shrink-0 rounded-3xl border border-emerald-500/30 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-extrabold text-white sm:text-2xl">
                  &ldquo;{result.story.title}&rdquo; Imported &amp; Ready!
                </h1>
                <p className="text-xs text-zinc-400">
                  Split into chapters, saved into storyline memory, and scanned for recastable
                  roles.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setFile(null);
                  setPastedText("");
                  setTitle("");
                  setSynopsis("");
                  setIsPublishedBook(false);
                  setBookAffiliateUrl("");
                }}
                className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/10"
              >
                Import Another
              </button>
              <Link
                to={`/stories/edit/${result.story.id}`}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-zinc-100 hover:bg-white/10"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Review Cast &amp; Chapters
              </Link>
              <Link
                to={`/stories/${result.story.id}`}
                className="cosmic-glow-btn inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
              >
                <Clapperboard className="h-3.5 w-3.5" />
                Open Casting Lobby &amp; Play →
              </Link>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-[#0b0d1a] px-4 py-3 text-center">
              <p className="text-xl font-extrabold text-white">{result.chapters_imported}</p>
              <p className="text-[11px] text-zinc-400">Chapters</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0b0d1a] px-4 py-3 text-center">
              <p className="text-xl font-extrabold text-amber-300">{result.roles_detected}</p>
              <p className="text-[11px] text-zinc-400">Cast Roles Found</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0b0d1a] px-4 py-3 text-center">
              <p className="text-xl font-extrabold text-violet-300">{result.chunks_indexed}</p>
              <p className="text-[11px] text-zinc-400">Story Passages Indexed</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0b0d1a] px-4 py-3 text-center">
              <p className="text-xl font-extrabold text-emerald-300">
                {(result.word_count || 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-zinc-400">Total Words</p>
            </div>
          </div>
        </div>

        {/* Bottom 2-Column Viewport-Locked Preview: Only Lists Scroll Internally */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-hidden lg:grid-cols-12">
          <div className="cosmic-card flex min-h-0 flex-col overflow-hidden rounded-3xl p-5 lg:col-span-6">
            <h2 className="mb-3 inline-flex shrink-0 items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Users className="h-4 w-4" />
              Detected Cast Roles ({result.story.roles.length})
            </h2>
            {result.story.roles.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
                No characters were auto-detected. Open Review Cast &amp; Chapters to add cast roles
                manually.
              </p>
            ) : (
              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
                {result.story.roles.map((role) => (
                  <div
                    key={role.id}
                    className="rounded-2xl border border-white/10 bg-[#0b0d1a] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white">{role.character_name}</span>
                        <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                          {role.role_name}
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold uppercase text-zinc-500">
                        {role.slot_type.replace("_", " ")}
                      </span>
                    </div>
                    {role.role_description && (
                      <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                        {role.role_description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="cosmic-card flex min-h-0 flex-col overflow-hidden rounded-3xl p-5 lg:col-span-6">
            <h2 className="mb-3 inline-flex shrink-0 items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
              <BookOpen className="h-4 w-4" />
              Imported Chapters ({result.story.chapters.length})
            </h2>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {result.story.chapters.map((ch) => (
                <div
                  key={ch.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0b0d1a] px-3.5 py-2.5 text-xs"
                >
                  <span className="truncate font-semibold text-zinc-100">
                    {ch.chapter_number}. {ch.title}
                  </span>
                  <span className="shrink-0 text-[11px] text-zinc-500">
                    {ch.content_text
                      ? `${ch.content_text.trim().split(/\s+/).length.toLocaleString()} words`
                      : "—"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-[1600px] flex-col overflow-y-auto px-4 py-4 sm:px-7 lg:overflow-hidden">
      <div className="mb-4 flex shrink-0 items-center gap-3.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
          <BookUp className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl font-extrabold text-white sm:text-2xl">
            Import a Book, Novel, or Short Story
          </h1>
          <p className="text-xs text-zinc-400 sm:text-sm">
            Upload <code className="text-xs text-violet-300">.txt</code>,{" "}
            <code className="text-xs text-violet-300">.pdf</code>, or{" "}
            <code className="text-xs text-violet-300">.epub</code> (or paste text) — we&apos;ll
            split chapters, build long-term story memory, and detect characters you can recast.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="min-h-0 flex-1">
        <div className="grid h-full min-h-0 grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Column: File Upload / Paste Source */}
          <div className="cosmic-card flex min-h-0 flex-col justify-between gap-4 rounded-3xl p-5 lg:col-span-7">
            <div className="flex min-h-0 flex-1 flex-col gap-3.5">
              {/* Mode Switch */}
              <div className="grid shrink-0 grid-cols-2 rounded-xl border border-violet-400/20 bg-[#0c0e1e] p-1">
                <button
                  type="button"
                  onClick={() => setTab("file")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                    tab === "file"
                      ? "bg-violet-600 text-white shadow-md shadow-violet-600/25"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload File (.txt / .pdf / .epub)
                </button>
                <button
                  type="button"
                  onClick={() => setTab("paste")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                    tab === "paste"
                      ? "bg-violet-600 text-white shadow-md shadow-violet-600/25"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  Paste Novel / Chapters
                </button>
              </div>

              {tab === "file" ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".txt,.pdf,.epub,text/plain,application/pdf,application/epub+zip"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const dropped = e.dataTransfer.files?.[0];
                      if (dropped) setFile(dropped);
                    }}
                    className="flex min-h-[200px] w-full flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-violet-400/25 bg-[#0b0d1a] px-6 py-8 text-center transition hover:border-violet-400/60 hover:bg-[#101327]"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
                      <Upload className="h-6 w-6" />
                    </div>
                    <p className="mt-3 text-sm font-bold text-white">
                      {file ? file.name : "Click or drag & drop a .txt, .pdf, or .epub file"}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      {file
                        ? `${(file.size / 1024).toFixed(1)} KB ready to import`
                        : "Up to 12 MB • Chapters are detected and split automatically"}
                    </p>
                  </button>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col">
                  <label className="mb-1.5 block shrink-0 text-xs font-semibold text-zinc-300">
                    Story / Novel Text *
                  </label>
                  <textarea
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder={
                      "Chapter 1: The Awakening\nPaste your story text here...\n\nChapter 2: ..."
                    }
                    className="min-h-[200px] w-full flex-1 resize-none rounded-2xl border border-violet-400/25 bg-[#0b0d1a] px-4 py-3 text-sm leading-relaxed text-white placeholder-zinc-500 outline-none focus:border-violet-400"
                  />
                </div>
              )}
            </div>

            {/* Clean 3-step summary strip */}
            <div className="grid shrink-0 grid-cols-1 gap-2.5 border-t border-white/10 pt-3.5 sm:grid-cols-3">
              <div className="rounded-xl border border-white/5 bg-[#0c0e1e] px-3 py-2">
                <p className="text-[11px] font-bold text-violet-200">1. Auto-Split Chapters</p>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Detects chapter breaks so you can edit or jump in anywhere.
                </p>
              </div>
              <div className="rounded-xl border border-white/5 bg-[#0c0e1e] px-3 py-2">
                <p className="text-[11px] font-bold text-amber-200">2. Detect Cast Roles</p>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Finds leads &amp; side characters ready for bot recasting.
                </p>
              </div>
              <div className="rounded-xl border border-white/5 bg-[#0c0e1e] px-3 py-2">
                <p className="text-[11px] font-bold text-emerald-200">3. Storyline Memory</p>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Recalls exact book passages during interactive scenes.
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Metadata & Import Action */}
          <div className="cosmic-card flex min-h-0 flex-col justify-between gap-4 rounded-3xl p-5 lg:col-span-5">
            <div className="space-y-3.5">
              <h2 className="text-sm font-extrabold text-white">Story Settings</h2>

              <div>
                <label className="mb-1 flex items-center text-xs font-semibold text-zinc-300">
                  Title (Optional)
                  <InfoTooltip
                    align="right"
                    text="Leave blank to automatically use the filename or first heading from your uploaded book."
                  />
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Auto-detected from file if left blank..."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-400"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">Genre</label>
                <CosmicSelect
                  size="sm"
                  ariaLabel="Genre"
                  value={genre}
                  onChange={setGenre}
                  options={GENRE_OPTIONS}
                />
              </div>

              <div>
                <label className="mb-1 flex items-center text-xs font-semibold text-zinc-300">
                  Synopsis Override (Optional)
                  <InfoTooltip
                    align="right"
                    text="Write your own short hook if you'd like, or leave it empty and we'll generate one from Chapter 1."
                  />
                </label>
                <textarea
                  rows={3}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="Leave blank to auto-generate from Chapter 1..."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-400"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-violet-400/20 bg-[#0c0e1e] p-3 text-xs">
                <input
                  type="checkbox"
                  checked={autoExtractCast}
                  onChange={(e) => setAutoExtractCast(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-amber-400"
                />
                <span>
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-200">
                    <Database className="h-3.5 w-3.5" />
                    Auto-detect cast roles &amp; build story memory
                  </span>
                  <span className="mt-0.5 block text-[11px] text-zinc-400">
                    Finds lead &amp; side characters and saves passages for storyline continuity.
                  </span>
                </span>
              </label>

              <div className="space-y-2 rounded-2xl border border-violet-400/20 bg-[#0c0e1e] p-3 text-xs">
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={isPublishedBook}
                    onChange={(e) => setIsPublishedBook(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-amber-400"
                  />
                  <span>
                    <span className="inline-flex items-center font-semibold text-zinc-100">
                      This is a published book (show Buy Link)
                      <InfoTooltip
                        align="right"
                        text="Check this if you're importing a published novel so readers can support the original author on Amazon. If left unchecked, we still auto-verify well-known published books and hide the card for personal drafts or PDFs."
                      />
                    </span>
                    <span className="mt-0.5 block text-[11px] text-zinc-400">
                      Hidden automatically for personal drafts &amp; unpublished files.
                    </span>
                  </span>
                </label>
                {isPublishedBook && (
                  <input
                    value={bookAffiliateUrl}
                    onChange={(e) => setBookAffiliateUrl(e.target.value)}
                    placeholder="Optional Amazon / store URL (auto-built from title if blank)"
                    className="w-full rounded-xl border border-violet-400/25 bg-[#12152c] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-400"
                  />
                )}
              </div>
            </div>

            <div className="shrink-0 space-y-2.5 border-t border-white/10 pt-3.5">
              {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={importing}
                className="cosmic-glow-btn inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white transition disabled:opacity-60"
              >
                <BookUp className="h-4 w-4" />
                {importing ? "Parsing, Detecting Cast & Building Memory..." : "Import & Prepare Story"}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
