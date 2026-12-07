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
  const [resultMobileTab, setResultMobileTab] = useState<"roles" | "chapters">("roles");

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
      <div className="mx-auto flex h-full w-full max-w-[1600px] flex-col gap-3 overflow-hidden px-3 py-3 sm:gap-4 sm:px-7 sm:py-4">
        {/* Compact Top Summary Banner */}
        <div className="cosmic-card shrink-0 rounded-2xl border border-emerald-500/30 p-3.5 sm:rounded-3xl sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 sm:h-11 sm:w-11 sm:rounded-2xl">
                <CheckCircle2 className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-base font-extrabold text-white sm:text-2xl">
                  &ldquo;{result.story.title}&rdquo; Ready!
                </h1>
                <p className="hidden text-xs text-zinc-400 sm:block">
                  Split into chapters, saved into storyline memory, and scanned for recastable
                  roles.
                </p>
              </div>
            </div>

            <div className="flex w-full items-center gap-1.5 sm:w-auto sm:gap-2">
              <button
                type="button"
                title="Import another book"
                onClick={() => {
                  setResult(null);
                  setFile(null);
                  setPastedText("");
                  setTitle("");
                  setSynopsis("");
                  setIsPublishedBook(false);
                  setBookAffiliateUrl("");
                }}
                className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 hover:bg-white/10 sm:px-3.5 sm:py-2 sm:text-xs"
              >
                <span className="sm:hidden">New</span>
                <span className="hidden sm:inline">Import Another</span>
              </button>
              <Link
                to={`/stories/edit/${result.story.id}`}
                title="Review Cast & Chapters"
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-100 hover:bg-white/10 sm:gap-1.5 sm:px-4 sm:py-2 sm:text-xs"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span className="sm:hidden">Edit</span>
                <span className="hidden sm:inline">Review Cast &amp; Chapters</span>
              </Link>
              <Link
                to={`/stories/${result.story.id}`}
                className="cosmic-glow-btn inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold text-white sm:flex-none sm:px-4 sm:py-2 sm:text-xs"
              >
                <Clapperboard className="h-3.5 w-3.5" />
                <span className="sm:hidden">Cast &amp; Play →</span>
                <span className="hidden sm:inline">Open Casting Lobby &amp; Play →</span>
              </Link>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-4 gap-1.5 sm:mt-4 sm:gap-3">
            <div className="rounded-xl border border-white/10 bg-[#0b0d1a] px-2 py-2 text-center sm:rounded-2xl sm:px-4 sm:py-3">
              <p className="text-sm font-extrabold text-white sm:text-xl">
                {result.chapters_imported}
              </p>
              <p className="text-[9px] text-zinc-400 sm:text-[11px]">Chapters</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0b0d1a] px-2 py-2 text-center sm:rounded-2xl sm:px-4 sm:py-3">
              <p className="text-sm font-extrabold text-amber-300 sm:text-xl">
                {result.roles_detected}
              </p>
              <p className="text-[9px] text-zinc-400 sm:text-[11px]">Roles</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0b0d1a] px-2 py-2 text-center sm:rounded-2xl sm:px-4 sm:py-3">
              <p className="text-sm font-extrabold text-violet-300 sm:text-xl">
                {result.chunks_indexed}
              </p>
              <p className="text-[9px] text-zinc-400 sm:text-[11px]">Passages</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0b0d1a] px-2 py-2 text-center sm:rounded-2xl sm:px-4 sm:py-3">
              <p className="text-sm font-extrabold text-emerald-300 sm:text-xl">
                {(result.word_count || 0).toLocaleString()}
              </p>
              <p className="text-[9px] text-zinc-400 sm:text-[11px]">Words</p>
            </div>
          </div>
        </div>

        {/* Mobile Tab Switcher for Result Lists */}
        <div className="grid shrink-0 grid-cols-2 rounded-xl border border-violet-400/20 bg-[#12152c] p-1 lg:hidden">
          <button
            type="button"
            onClick={() => setResultMobileTab("roles")}
            className={`rounded-lg py-1.5 text-xs font-bold transition ${
              resultMobileTab === "roles" ? "bg-violet-600 text-white" : "text-zinc-400"
            }`}
          >
            Cast ({result.story.roles.length})
          </button>
          <button
            type="button"
            onClick={() => setResultMobileTab("chapters")}
            className={`rounded-lg py-1.5 text-xs font-bold transition ${
              resultMobileTab === "chapters" ? "bg-violet-600 text-white" : "text-zinc-400"
            }`}
          >
            Chapters ({result.story.chapters.length})
          </button>
        </div>

        {/* Bottom 2-Column Viewport-Locked Preview: Only Lists Scroll Internally */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-hidden lg:grid-cols-12">
          <div
            className={`${resultMobileTab === "roles" ? "flex" : "hidden lg:flex"} cosmic-card min-h-0 flex-col overflow-hidden rounded-2xl p-3.5 sm:rounded-3xl sm:p-5 lg:col-span-6`}
          >
            <h2 className="mb-2.5 hidden shrink-0 items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300 lg:inline-flex">
              <Users className="h-4 w-4" />
              Detected Cast Roles ({result.story.roles.length})
            </h2>
            {result.story.roles.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
                No characters were auto-detected. Open Review Cast &amp; Chapters to add cast roles
                manually.
              </p>
            ) : (
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1 sm:space-y-2.5">
                {result.story.roles.map((role) => (
                  <div
                    key={role.id}
                    className="rounded-xl border border-white/10 bg-[#0b0d1a] p-3 sm:rounded-2xl sm:p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span className="text-xs font-bold text-white sm:text-sm">
                          {role.character_name}
                        </span>
                        <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                          {role.role_name}
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold uppercase text-zinc-500">
                        {role.slot_type.replace("_", " ")}
                      </span>
                    </div>
                    {role.role_description && (
                      <p className="mt-1 text-[11px] leading-relaxed text-zinc-400 sm:mt-1.5 sm:text-xs">
                        {role.role_description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div
            className={`${resultMobileTab === "chapters" ? "flex" : "hidden lg:flex"} cosmic-card min-h-0 flex-col overflow-hidden rounded-2xl p-3.5 sm:rounded-3xl sm:p-5 lg:col-span-6`}
          >
            <h2 className="mb-2.5 hidden shrink-0 items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300 lg:inline-flex">
              <BookOpen className="h-4 w-4" />
              Imported Chapters ({result.story.chapters.length})
            </h2>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {result.story.chapters.map((ch) => (
                <div
                  key={ch.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0b0d1a] px-3 py-2 text-xs sm:px-3.5 sm:py-2.5"
                >
                  <span className="truncate font-semibold text-zinc-100">
                    {ch.chapter_number}. {ch.title}
                  </span>
                  <span className="shrink-0 text-[11px] text-zinc-500">
                    {ch.content_text
                      ? `${ch.content_text.trim().split(/\s+/).length.toLocaleString()}w`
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
    <div className="mx-auto flex h-full w-full max-w-[1600px] flex-col overflow-y-auto px-3 py-3 sm:px-7 sm:py-4 lg:overflow-hidden">
      <div className="mb-3 flex shrink-0 items-center gap-2.5 sm:mb-4 sm:gap-3.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300 sm:h-10 sm:w-10 sm:rounded-2xl">
          <BookUp className="h-4 w-4 sm:h-5 sm:w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-extrabold text-white sm:text-2xl">
            <span className="sm:hidden">Import Book</span>
            <span className="hidden sm:inline">Import a Book, Novel, or Short Story</span>
          </h1>
          <p className="hidden text-xs text-zinc-400 sm:block sm:text-sm">
            Upload <code className="text-xs text-violet-300">.txt</code>,{" "}
            <code className="text-xs text-violet-300">.pdf</code>, or{" "}
            <code className="text-xs text-violet-300">.epub</code> (or paste text) — we&apos;ll
            split chapters, build long-term story memory, and detect characters you can recast.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="min-h-0 flex-1">
        <div className="grid h-full min-h-0 grid-cols-1 gap-3.5 sm:gap-5 lg:grid-cols-12">
          {/* Left Column: File Upload / Paste Source */}
          <div className="cosmic-card flex min-h-0 flex-col justify-between gap-3 rounded-2xl p-3.5 sm:gap-4 sm:rounded-3xl sm:p-5 lg:col-span-7">
            <div className="flex min-h-0 flex-1 flex-col gap-3">
              {/* Mode Switch */}
              <div className="grid shrink-0 grid-cols-2 rounded-xl border border-violet-400/20 bg-[#0c0e1e] p-1">
                <button
                  type="button"
                  onClick={() => setTab("file")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition sm:py-2 ${
                    tab === "file"
                      ? "bg-violet-600 text-white shadow-md shadow-violet-600/25"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span className="sm:hidden">Upload File</span>
                  <span className="hidden sm:inline">Upload File (.txt / .pdf / .epub)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab("paste")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition sm:py-2 ${
                    tab === "paste"
                      ? "bg-violet-600 text-white shadow-md shadow-violet-600/25"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span className="sm:hidden">Paste Text</span>
                  <span className="hidden sm:inline">Paste Novel / Chapters</span>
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
                    className="flex min-h-[120px] w-full flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-violet-400/25 bg-[#0b0d1a] px-4 py-4 text-center transition hover:border-violet-400/60 hover:bg-[#101327] sm:min-h-[200px] sm:px-6 sm:py-8"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 sm:h-12 sm:w-12 sm:rounded-2xl">
                      <Upload className="h-5 w-5 sm:h-6 sm:w-6" />
                    </div>
                    <p className="mt-2 text-xs font-bold text-white sm:mt-3 sm:text-sm">
                      {file ? file.name : "Tap to select .txt, .pdf, or .epub"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-400 sm:mt-1 sm:text-xs">
                      {file
                        ? `${(file.size / 1024).toFixed(1)} KB ready`
                        : "Up to 12 MB • Auto-splits chapters"}
                    </p>
                  </button>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col">
                  <label className="mb-1 block shrink-0 text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                    Story / Novel Text *
                  </label>
                  <textarea
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder={
                      "Chapter 1: The Awakening\nPaste your story text here...\n\nChapter 2: ..."
                    }
                    className="min-h-[130px] w-full flex-1 resize-none rounded-2xl border border-violet-400/25 bg-[#0b0d1a] px-3 py-2 text-xs leading-relaxed text-white placeholder-zinc-500 outline-none focus:border-violet-400 sm:min-h-[200px] sm:px-4 sm:py-3 sm:text-sm"
                  />
                </div>
              )}
            </div>

            {/* Clean 3-step summary strip (desktop only so mobile reaches settings immediately) */}
            <div className="hidden shrink-0 grid-cols-3 gap-2.5 border-t border-white/10 pt-3.5 sm:grid">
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
          <div className="cosmic-card flex min-h-0 flex-col justify-between gap-3 rounded-2xl p-3.5 sm:gap-4 sm:rounded-3xl sm:p-5 lg:col-span-5">
            <div className="space-y-3 sm:space-y-3.5">
              <h2 className="text-xs font-extrabold text-white sm:text-sm">Story Settings</h2>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-1 sm:gap-3.5">
                <div>
                  <label className="mb-1 flex items-center text-[11px] font-semibold text-zinc-300 sm:text-xs">
                    Title (Optional)
                    <InfoTooltip
                      align="right"
                      text="Leave blank to automatically use the filename or first heading from your uploaded book."
                    />
                  </label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Auto-detected..."
                    className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-400 sm:px-3.5 sm:py-2 sm:text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:text-xs">
                    Genre
                  </label>
                  <CosmicSelect
                    size="sm"
                    ariaLabel="Genre"
                    value={genre}
                    onChange={setGenre}
                    options={GENRE_OPTIONS}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 flex items-center text-[11px] font-semibold text-zinc-300 sm:text-xs">
                  Synopsis Override (Optional)
                  <InfoTooltip
                    align="right"
                    text="Write your own short hook if you'd like, or leave it empty and we'll generate one from Chapter 1."
                  />
                </label>
                <textarea
                  rows={2}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="Leave blank to auto-generate from Chapter 1..."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-400 sm:min-h-[78px] sm:px-3.5 sm:py-2 sm:text-sm"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-violet-400/20 bg-[#0c0e1e] p-2.5 text-[11px] sm:gap-2.5 sm:rounded-2xl sm:p-3 sm:text-xs">
                <input
                  type="checkbox"
                  checked={autoExtractCast}
                  onChange={(e) => setAutoExtractCast(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 accent-amber-400 sm:h-4 sm:w-4"
                />
                <span>
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-200">
                    <Database className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                    Auto-detect cast &amp; story memory
                  </span>
                  <span className="mt-0.5 hidden text-[11px] text-zinc-400 sm:block">
                    Finds lead &amp; side characters and saves passages for storyline continuity.
                  </span>
                </span>
              </label>

              <div className="space-y-2 rounded-xl border border-violet-400/20 bg-[#0c0e1e] p-2.5 text-[11px] sm:rounded-2xl sm:p-3 sm:text-xs">
                <label className="flex cursor-pointer items-start gap-2 sm:gap-2.5">
                  <input
                    type="checkbox"
                    checked={isPublishedBook}
                    onChange={(e) => setIsPublishedBook(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 accent-amber-400 sm:h-4 sm:w-4"
                  />
                  <span>
                    <span className="inline-flex items-center font-semibold text-zinc-100">
                      Published book (show Buy Link)
                      <InfoTooltip
                        align="right"
                        text="Check this if you're importing a published novel so readers can support the original author on Amazon. If left unchecked, we still auto-verify well-known published books and hide the card for personal drafts or PDFs."
                      />
                    </span>
                    <span className="mt-0.5 hidden text-[11px] text-zinc-400 sm:block">
                      Hidden automatically for personal drafts &amp; unpublished files.
                    </span>
                  </span>
                </label>
                {isPublishedBook && (
                  <input
                    value={bookAffiliateUrl}
                    onChange={(e) => setBookAffiliateUrl(e.target.value)}
                    placeholder="Optional Amazon / store URL"
                    className="w-full rounded-xl border border-violet-400/25 bg-[#12152c] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-400"
                  />
                )}
              </div>
            </div>

            <div className="shrink-0 space-y-2 border-t border-white/10 pt-3 sm:space-y-2.5 sm:pt-3.5">
              {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={importing}
                className="cosmic-glow-btn inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold text-white transition disabled:opacity-60 sm:text-sm"
              >
                <BookUp className="h-4 w-4" />
                {importing ? "Importing..." : "Import & Prepare Story"}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
