import { Clapperboard, Plus, Search, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CharacterCard } from "../components/CharacterCard";
import { BRAND } from "../config/brand";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import type { CharacterCard as CharacterCardType } from "../types";

const QUICK_TAGS = [
  "all",
  "fantasy",
  "sci-fi",
  "mystery",
  "romance",
  "male-lead",
  "female-lead",
  "anti-hero",
  "anime",
];

export function DiscoverPage() {
  const { user } = useAuth();
  const [bots, setBots] = useState<CharacterCardType[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState("all");
  const [castableOnly, setCastableOnly] = useState(false);
  const [sort, setSort] = useState<"popular" | "newest">("popular");
  const [provider, setProvider] = useState<string>("");

  useEffect(() => {
    api
      .health()
      .then((h) => setProvider(h.active_llm_provider))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const timer = setTimeout(() => {
      api
        .discoverCharacters({
          q: query.trim() || undefined,
          tag: selectedTag === "all" ? undefined : selectedTag,
          castable_only: castableOnly,
          sort,
        })
        .then((list) => {
          if (active) setBots(list);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, selectedTag, castableOnly, sort]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#171329] via-[#12121e] to-[#1a1520] p-7 sm:p-10">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-violet-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl" />

        <div className="relative max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/25 bg-violet-500/10 px-3 py-1 text-xs font-semibold text-violet-200">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            {BRAND.name} • Phase 1 Live
            {provider && (
              <span className="ml-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wider text-zinc-200">
                Engine: {provider}
              </span>
            )}
          </div>

          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Build unforgettable AI characters.{" "}
            <span className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-amber-200 bg-clip-text text-transparent">
              Cast them into any story.
            </span>
          </h1>
          <p className="mt-3.5 max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
            Chat in clean separated speech &amp; plot-action bubbles—or take the director&apos;s chair
            in User-Led Plot mode. Every castable bot you create today will be ready to drop into
            interactive stories and imported novels.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to={user ? "/studio/new" : "/auth"}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:bg-violet-500"
            >
              <Plus className="h-4 w-4" />
              Create Your Character Bot
            </Link>
            <Link
              to={user ? "/personas" : "/auth"}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-zinc-100 transition hover:bg-white/10"
            >
              Set Up Your Persona
            </Link>
          </div>
        </div>
      </section>

      {/* Search & Filters */}
      <section className="mt-8 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-xl">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search characters by name, vibe, or backstory..."
              className="w-full rounded-xl border border-white/10 bg-[#12121c] py-2.5 pl-10 pr-4 text-sm text-zinc-100 placeholder-zinc-500 outline-none transition focus:border-violet-500/60"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCastableOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                castableOnly
                  ? "border-amber-400/40 bg-amber-400/15 text-amber-200"
                  : "border-white/10 bg-[#12121c] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Clapperboard className="h-3.5 w-3.5" />
              Story-Castable Only
            </button>

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as "popular" | "newest")}
              className="rounded-xl border border-white/10 bg-[#12121c] px-3 py-2 text-xs font-semibold text-zinc-200 outline-none focus:border-violet-500/60"
            >
              <option value="popular">Most Chatted</option>
              <option value="newest">Newest</option>
            </select>
          </div>
        </div>

        {/* Tag Chips */}
        <div className="flex flex-wrap gap-2">
          {QUICK_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag(tag)}
              className={`rounded-full px-3.5 py-1 text-xs font-medium capitalize transition ${
                selectedTag === tag
                  ? "bg-violet-600 text-white"
                  : "border border-white/10 bg-[#12121c] text-zinc-400 hover:border-white/20 hover:text-zinc-200"
              }`}
            >
              {tag === "all" ? "All Characters" : `#${tag}`}
            </button>
          ))}
        </div>
      </section>

      {/* Grid */}
      <section className="mt-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="h-56 animate-pulse rounded-2xl border border-white/5 bg-[#12121c]"
              />
            ))}
          </div>
        ) : bots.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-[#11111a] p-12 text-center">
            <p className="text-base font-semibold text-zinc-200">No characters match your filter.</p>
            <p className="mt-1 text-sm text-zinc-500">
              Try another search term, or create the very first character for this vibe.
            </p>
            <Link
              to={user ? "/studio/new" : "/auth"}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500"
            >
              <Plus className="h-4 w-4" />
              Create Character
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {bots.map((bot) => (
              <CharacterCard key={bot.id} bot={bot} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
