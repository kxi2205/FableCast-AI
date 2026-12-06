import {
  BookUp,
  CheckCircle2,
  Clapperboard,
  Database,
  Edit3,
  FileText,
  Upload,
} from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import type { ImportBookResponse } from "../types";

const GENRES = ["fantasy", "sci-fi", "romance", "mystery", "thriller", "historical", "drama", "classic"];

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
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="rounded-3xl border border-emerald-500/30 bg-[#12121c] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-white">
            &ldquo;{result.story.title}&rdquo; Imported &amp; Indexed!
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Your book has been split into chapters, saved into storyline memory for
            continuity, and scanned for recastable roles.
          </p>

          <div className="mt-6 grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-white/10 bg-[#0b0b12] p-4">
              <p className="text-2xl font-extrabold text-white">{result.chapters_imported}</p>
              <p className="text-xs text-zinc-400">Chapters</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0b0b12] p-4">
              <p className="text-2xl font-extrabold text-amber-300">{result.roles_detected}</p>
              <p className="text-xs text-zinc-400">Cast Roles Found</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0b0b12] p-4">
              <p className="text-2xl font-extrabold text-violet-300">{result.chunks_indexed}</p>
              <p className="text-xs text-zinc-400">Story Passages Indexed</p>
            </div>
          </div>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Link
              to={`/stories/edit/${result.story.id}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-zinc-100 hover:bg-white/10"
            >
              <Edit3 className="h-4 w-4" />
              Review Cast &amp; Chapters
            </Link>
            <Link
              to={`/stories/${result.story.id}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-violet-600/25 hover:bg-violet-500"
            >
              <Clapperboard className="h-4 w-4" />
              Open Casting Lobby &amp; Play →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="rounded-3xl border border-white/10 bg-[#12121c] p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
            <BookUp className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-white">Import a Book, Novel, or Short Story</h1>
            <p className="text-sm text-zinc-400">
              Upload <code className="text-xs text-violet-300">.txt</code>,{" "}
              <code className="text-xs text-violet-300">.pdf</code>, or{" "}
              <code className="text-xs text-violet-300">.epub</code> (or paste text) — we&apos;ll
              build long-term story memory and detect characters so you can recast any bot into the story.
            </p>
          </div>
        </div>

        {/* Mode Switch */}
        <div className="mt-6 grid grid-cols-2 rounded-xl bg-white/5 p-1">
          <button
            type="button"
            onClick={() => setTab("file")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === "file" ? "bg-violet-600 text-white" : "text-zinc-400 hover:text-white"
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            Upload File (.txt / .pdf / .epub)
          </button>
          <button
            type="button"
            onClick={() => setTab("paste")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === "paste" ? "bg-violet-600 text-white" : "text-zinc-400 hover:text-white"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Paste Novel / Chapters
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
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
                className="flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/15 bg-[#0b0b12] px-6 py-10 text-center transition hover:border-violet-500/50 hover:bg-[#0f0f1a]"
              >
                <Upload className="h-8 w-8 text-violet-300" />
                <p className="mt-3 text-sm font-semibold text-white">
                  {file ? file.name : "Click to choose a .txt, .pdf, or .epub file"}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {file
                    ? `${(file.size / 1024).toFixed(1)} KB ready to parse & index`
                    : "Up to 12 MB • Chapters split automatically"}
                </p>
              </button>
            </div>
          ) : (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Story / Novel Text *
              </label>
              <textarea
                rows={10}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder={"Chapter 1: The Awakening\nPaste your story text here...\n\nChapter 2: ..."}
                className="w-full rounded-2xl border border-white/10 bg-[#0b0b12] px-4 py-3 text-sm text-white placeholder-zinc-500 outline-none focus:border-violet-500"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Title (optional — auto-detected from file)
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Pride and Prejudice"
                className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">Genre</label>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm capitalize text-white outline-none focus:border-violet-500"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Synopsis Override (optional)
            </label>
            <textarea
              rows={2}
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
              placeholder="Leave blank to auto-generate from Chapter 1..."
              className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-500"
            />
          </div>

          <label className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-[#0c0c14] p-4 text-xs">
            <input
              type="checkbox"
              checked={autoExtractCast}
              onChange={(e) => setAutoExtractCast(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-amber-400"
            />
            <span>
              <span className="inline-flex items-center gap-1 font-semibold text-amber-200">
                <Database className="h-3.5 w-3.5" />
                Auto-detect recastable cast roles &amp; build story memory
              </span>
              <span className="mt-0.5 block text-zinc-400">
                Scans opening chapters for lead &amp; supporting characters and saves the entire
                text into storyline memory so the AI preserves the plot during roleplay.
              </span>
            </span>
          </label>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={importing}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-3 text-sm font-bold text-white shadow-lg shadow-violet-600/25 transition hover:bg-violet-500 disabled:opacity-60"
          >
            <BookUp className="h-4 w-4" />
            {importing ? "Parsing, Detecting Cast & Building Memory..." : "Import & Prepare Story"}
          </button>
        </form>
      </div>
    </div>
  );
}
