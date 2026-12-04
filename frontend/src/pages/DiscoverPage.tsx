import { Clapperboard, Feather, Plus, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CharacterCard } from "../components/CharacterCard";
import { useAuth } from "../context/AuthContext";
import { useReactions } from "../context/ReactionsContext";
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
  const { reactions } = useReactions();
  const [searchParams] = useSearchParams();

  const [bots, setBots] = useState<CharacterCardType[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"trending" | "newest" | "favorites">("trending");
  const [selectedTag, setSelectedTag] = useState("all");
  const [castableOnly, setCastableOnly] = useState(false);

  const query = searchParams.get("q") || "";

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .discoverCharacters({
        q: query.trim() || undefined,
        tag: selectedTag === "all" ? undefined : selectedTag,
        castable_only: castableOnly,
        sort: activeTab === "newest" ? "newest" : "popular",
      })
      .then((list) => {
        if (active) setBots(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [query, selectedTag, castableOnly, activeTab]);

  const favIds = new Set([...reactions.liked_characters, ...reactions.bookmarked_characters]);
  const visibleBots =
    activeTab === "favorites" ? bots.filter((b) => favIds.has(b.id)) : bots;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-[11px] font-bold text-violet-200">
            <Sparkles className="h-3.5 w-3.5 text-fuchsia-300" />
            Fablecast AI Universe
          </span>
          <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Explore AI Characters &amp; Roleplay Worlds
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Chat 1-on-1 in separated scene bubbles, or cast any character below into interactive
            stories &amp; imported novels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/stories"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/10 px-4 py-2.5 text-xs font-bold text-amber-200 transition hover:bg-amber-400/20"
          >
            <Feather className="h-3.5 w-3.5" />
            Recast a Story
          </Link>
          <Link
            to={user ? "/studio/new" : "/auth"}
            className="cosmic-glow-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white transition"
          >
            <Plus className="h-4 w-4" />
            Create Character
          </Link>
        </div>
      </div>

      {/* Tabs + Castable Filter (matching mockup underlined tab bar) */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-b border-violet-500/15 pb-3">
        <div className="flex items-center gap-6">
          {[
            { id: "trending" as const, label: "Trending Now" },
            { id: "newest" as const, label: "Newest" },
            { id: "favorites" as const, label: "My Favorites" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`relative pb-2 text-sm font-bold transition ${
                activeTab === t.id ? "text-white" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {t.label}
              {activeTab === t.id && (
                <span className="absolute bottom-[-13px] left-0 right-0 h-0.5 rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400 shadow-[0_0_10px_#a855f7]" />
              )}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setCastableOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
            castableOnly
              ? "border-amber-400/50 bg-amber-400/15 text-amber-200"
              : "border-violet-400/20 bg-[#14172e] text-zinc-300 hover:border-violet-400/45"
          }`}
        >
          <Clapperboard className="h-3.5 w-3.5" />
          Story-Castable Only
        </button>
      </div>

      {/* Tag Filter Pills (horizontally swipeable on mobile) */}
      <div className="mt-4 flex flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
        {QUICK_TAGS.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setSelectedTag(tag)}
            className={`shrink-0 rounded-full px-3.5 py-1 text-xs font-semibold capitalize transition ${
              selectedTag === tag
                ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md shadow-violet-600/30"
                : "border border-violet-400/20 bg-[#14172e]/80 text-zinc-300 hover:border-violet-400/45 hover:text-white"
            }`}
          >
            {tag === "all" ? "All Genres" : tag}
          </button>
        ))}
        {query && (
          <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-200">
            Search: &ldquo;{query}&rdquo;
          </span>
        )}
      </div>

      {/* 4-Column Visual Artwork Grid (matching mockup density!) */}
      <section className="mt-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-72 animate-pulse rounded-2xl border border-violet-500/15 bg-[#14172e]/70"
              />
            ))}
          </div>
        ) : visibleBots.length === 0 ? (
          <div className="cosmic-card rounded-3xl p-12 text-center">
            <p className="text-base font-bold text-white">
              {activeTab === "favorites"
                ? "No favorite characters yet."
                : "No characters match your filter."}
            </p>
            <p className="mt-1 text-sm text-zinc-400">
              {activeTab === "favorites"
                ? "Tap the heart or bookmark icon on any character card to build your favorites shelf."
                : "Try another tag or create a brand-new character bot."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {visibleBots.map((bot) => (
              <CharacterCard key={bot.id} bot={bot} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
