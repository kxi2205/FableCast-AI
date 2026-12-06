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
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6">
        {/* Top Summary Banner */}
        <div className="cosmic-card rounded-3xl border border-emerald-500/30 p-6 sm:p-7">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div>
                <h1 className="text-2xl font-extrabold text-white">
                  &ldquo;{result.story.title}&rdquo; Imported &amp; Ready!
                </h1>
                <p className="mt-1 text-sm text-zinc-400">
                  Your book has been split into chapters, saved into storyline memory for
                  continuity, and scanned for recastable roles.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setFile(null);
                  setPastedText("");
                  setTitle("");
                  setSynopsis("");
                }}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-zinc-300 hover:bg-white/10"
              >
                Import Another
              </button>
              <Link
                to={`/stories/edit/${result.story.id}`}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-zinc-100 hover:bg-white/10"
              >
                <Edit3 className="h-4 w-4" />
                Review Cast &amp; Chapters
              </Link>
              <Link
                to={`/stories/${result.story.id}`}
                className="cosmic-glow-btn inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white"
              >
                <Clapperboard className="h-4 w-4" />
                Open Casting Lobby &amp; Play →
              </Link>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-[#0b0d1a] p-4 text-center">
              <p className="text-2xl font-extrabold text-white">{result.chapters_imported}</p>
              <p className="text-xs text-zinc-400">Chapters</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0b0d1a] p-4 text-center">
              <p className="text-2xl font-extrabold text-amber-300">{result.roles_detected}</p>
              <p className="text-xs text-zinc-400">Cast Roles Found</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0b0d1a] p-4 text-center">
              <p className="text-2xl font-extrabold text-violet-300">{result.chunks_indexed}</p>
              <p className="text-xs text-zinc-400">Story Passages Indexed</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0b0d1a] p-4 text-center">
              <p className="text-2xl font-extrabold text-emerald-300">
                {(result.word_count || 0).toLocaleString()}
              </p>
              <p className="text-xs text-zinc-400">Total Words</p>
            </div>
          </div>
        </div>

        {/* Bottom 2-Column Preview: Detected Cast + Imported Chapters */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="cosmic-card rounded-3xl p-6 lg:col-span-6">
            <h2 className="mb-3 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Users className="h-4 w-4" />
              Detected Cast Roles ({result.story.roles.length})
            </h2>
            {result.story.roles.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
                No characters were auto-detected. Open Review Cast &amp; Chapters to add cast roles
                manually.
              </p>
            ) : (
              <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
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

          <div className="cosmic-card rounded-3xl p-6 lg:col-span-6">
            <h2 className="mb-3 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
              <BookOpen className="h-4 w-4" />
              Imported Chapters ({result.story.chapters.length})
            </h2>
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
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
    <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6">
      <div className="mb-6 flex items-center gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
          <BookUp className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
            Import a Book, Novel, or Short Story
          </h1>
          <p className="mt-0.5 text-sm text-zinc-400">
            Upload <code className="text-xs text-violet-300">.txt</code>,{" "}
            <code className="text-xs text-violet-300">.pdf</code>, or{" "}
            <code className="text-xs text-violet-300">.epub</code> (or paste text) — we&apos;ll
            split chapters, build long-term story memory, and detect characters you can recast.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: File Upload / Paste Source */}
          <div className="cosmic-card flex flex-col justify-between space-y-5 rounded-3xl p-6 lg:col-span-7">
            <div className="space-y-4">
              {/* Mode Switch */}
              <div className="grid grid-cols-2 rounded-xl border border-violet-400/20 bg-[#0c0e1e] p-1">
                <button
                  type="button"
                  onClick={() => setTab("file")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold transition ${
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
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold transition ${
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
                <div>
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
                    className="flex min-h-[260px] w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-violet-400/25 bg-[#0b0d1a] px-6 py-10 text-center transition hover:border-violet-400/60 hover:bg-[#101327]"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
                      <Upload className="h-6 w-6" />
                    </div>
                    <p className="mt-3.5 text-sm font-bold text-white">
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
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    Story / Novel Text *
                  </label>
                  <textarea
                    rows={12}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder={
                      "Chapter 1: The Awakening\nPaste your story text here...\n\nChapter 2: ..."
                    }
                    className="w-full rounded-2xl border border-violet-400/25 bg-[#0b0d1a] px-4 py-3 text-sm leading-relaxed text-white placeholder-zinc-500 outline-none focus:border-violet-400"
                  />
                </div>
              )}
            </div>

            {/* Clean 3-step summary strip */}
            <div className="grid grid-cols-1 gap-2.5 border-t border-white/10 pt-4 sm:grid-cols-3">
              <div className="rounded-xl border border-white/5 bg-[#0c0e1e] px-3 py-2.5">
                <p className="text-[11px] font-bold text-violet-200">1. Auto-Split Chapters</p>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Detects chapter breaks so you can edit or jump in anywhere.
                </p>
              </div>
              <div className="rounded-xl border border-white/5 bg-[#0c0e1e] px-3 py-2.5">
                <p className="text-[11px] font-bold text-amber-200">2. Detect Cast Roles</p>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Finds leads &amp; side characters ready for bot recasting.
                </p>
              </div>
              <div className="rounded-xl border border-white/5 bg-[#0c0e1e] px-3 py-2.5">
                <p className="text-[11px] font-bold text-emerald-200">3. Storyline Memory</p>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Recalls exact book passages during interactive scenes.
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Metadata & Import Action */}
          <div className="cosmic-card flex flex-col justify-between space-y-5 rounded-3xl p-6 lg:col-span-5">
            <div className="space-y-4">
              <h2 className="text-sm font-extrabold text-white">Story Settings</h2>

              <div>
                <label className="mb-1.5 flex items-center text-xs font-semibold text-zinc-300">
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
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">Genre</label>
                <CosmicSelect
                  ariaLabel="Genre"
                  value={genre}
                  onChange={setGenre}
                  options={GENRE_OPTIONS}
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center text-xs font-semibold text-zinc-300">
                  Synopsis Override (Optional)
                  <InfoTooltip
                    align="right"
                    text="Write your own short hook if you'd like, or leave it empty and we'll generate one from Chapter 1."
                  />
                </label>
                <textarea
                  rows={4}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="Leave blank to auto-generate from Chapter 1..."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-violet-400/20 bg-[#0c0e1e] p-4 text-xs">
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
                  <span className="mt-0.5 block text-zinc-400">
                    Scans opening chapters for lead &amp; supporting characters and saves passages
                    into storyline memory so the AI stays true to the plot.
                  </span>
                </span>
              </label>
            </div>

            <div className="space-y-3 border-t border-white/10 pt-4">
              {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={importing}
                className="cosmic-glow-btn inline-flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white transition disabled:opacity-60"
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
