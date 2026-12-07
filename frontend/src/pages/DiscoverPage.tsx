import { ChevronDown, Clapperboard, Feather, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CharacterCard } from "../components/CharacterCard";
import { useAuth } from "../context/AuthContext";
import { useReactions } from "../context/ReactionsContext";
import { api } from "../lib/api";
import type { CharacterCard as CharacterCardType } from "../types";

const QUICK_TAGS = [
  "fantasy",
  "sci-fi",
  "mystery",
  "romance",
  "male-lead",
  "female-lead",
  "anti-hero",
  "anime",
  "slow-burn",
  "adventure",
];

export function DiscoverPage() {
  const { user } = useAuth();
  const { reactions } = useReactions();
  const [searchParams] = useSearchParams();

  const [bots, setBots] = useState<CharacterCardType[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"trending" | "newest" | "favorites">("trending");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagsExpanded, setTagsExpanded] = useState(false);
  const [castableOnly, setCastableOnly] = useState(false);

  const query = searchParams.get("q") || "";

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .discoverCharacters({
        q: query.trim() || undefined,
        tags: selectedTags.length > 0 ? selectedTags : undefined,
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
  }, [query, selectedTags, castableOnly, activeTab, user?.show_nsfw]);

  const favIds = new Set([...reactions.liked_characters, ...reactions.bookmarked_characters]);
  const visibleBots =
    activeTab === "favorites" ? bots.filter((b) => favIds.has(b.id)) : bots;

  return (
    <div className="mx-auto w-full max-w-[1600px] px-3 py-3 sm:px-7 sm:py-6">
      {/* Header Row — compact 1-row bar on mobile, spacious hero header on desktop */}
      <div className="flex items-center justify-between gap-2 sm:items-end sm:gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-extrabold tracking-tight text-white sm:text-3xl">
            <span className="sm:hidden">Discover</span>
            <span className="hidden sm:inline">Explore Characters &amp; Roleplay Worlds</span>
          </h1>
          <p className="mt-1 hidden text-sm text-zinc-400 sm:block">
            Chat 1-on-1 in separated scene bubbles, or cast any character below into interactive
            stories &amp; imported novels.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <Link
            to="/stories"
            title="Recast a Story"
            className="inline-flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 transition hover:bg-amber-400/20 sm:gap-1.5 sm:px-4 sm:py-2.5 sm:text-xs"
          >
            <Feather className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Recast a Story</span>
            <span className="sm:hidden">Stories</span>
          </Link>
          <Link
            to={user ? "/studio/new" : "/auth"}
            title="Create Character"
            className="cosmic-glow-btn inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white transition sm:gap-1.5 sm:px-4 sm:py-2.5 sm:text-xs"
          >
            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">Create Character</span>
            <span className="sm:hidden">Bot</span>
          </Link>
        </div>
      </div>

      {/* Tabs + Castable Filter — single clean row on mobile */}
      <div className="mt-3 flex items-center justify-between gap-2 border-b border-violet-500/15 pb-2.5 sm:mt-6 sm:pb-3">
        <div className="flex items-center gap-4 sm:gap-6">
          {[
            { id: "trending" as const, label: "Trending Now", shortLabel: "Popular" },
            { id: "newest" as const, label: "Newest", shortLabel: "New" },
            { id: "favorites" as const, label: "My Favorites", shortLabel: "Saved" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`relative pb-1.5 text-xs font-bold transition sm:pb-2 sm:text-sm ${
                activeTab === t.id ? "text-white" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <span className="sm:hidden">{t.shortLabel}</span>
              <span className="hidden sm:inline">{t.label}</span>
              {activeTab === t.id && (
                <span className="absolute bottom-[-11px] left-0 right-0 h-0.5 rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400 shadow-[0_0_10px_#a855f7] sm:bottom-[-13px]" />
              )}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setCastableOnly((v) => !v)}
          title="Story-Castable Only"
          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-xs ${
            castableOnly
              ? "border-amber-400/50 bg-amber-400/15 text-amber-200"
              : "border-violet-400/20 bg-[#14172e] text-zinc-300 hover:border-violet-400/45"
          }`}
        >
          <Clapperboard className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
          <span className="sm:hidden">Castable</span>
          <span className="hidden sm:inline">Story-Castable Only</span>
        </button>
      </div>

      {/* Collapsible Multi-Select Tags on Mobile (ChevronDown unfolds all tags!), always expanded on Desktop */}
      <div className="mt-2.5 sm:mt-4">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setSelectedTags([])}
            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition sm:px-3.5 sm:text-xs ${
              selectedTags.length === 0
                ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md shadow-violet-600/30"
                : "border border-violet-400/20 bg-[#14172e]/80 text-zinc-300 hover:border-violet-400/45 hover:text-white"
            }`}
          >
            All
          </button>

          {QUICK_TAGS.map((tag, idx) => {
            const active = selectedTags.includes(tag);
            const hideCollapsedMobile = !tagsExpanded && !active && idx >= 3;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className={`${hideCollapsedMobile ? "hidden sm:inline-flex" : "inline-flex"} shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize transition sm:px-3.5 sm:text-xs ${
                  active
                    ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md shadow-violet-600/30"
                    : "border border-violet-400/20 bg-[#14172e]/80 text-zinc-300 hover:border-violet-400/45 hover:text-white"
                }`}
              >
                {tag}
              </button>
            );
          })}

          {/* Mobile Expand / Collapse Tags Chevron */}
          <button
            type="button"
            onClick={() => setTagsExpanded((v) => !v)}
            aria-label={tagsExpanded ? "Collapse tags" : "Show more tags"}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-violet-400/25 bg-[#14172e] text-zinc-300 transition hover:border-violet-400/60 sm:hidden"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${tagsExpanded ? "rotate-180 text-violet-300" : ""}`}
            />
          </button>

          {selectedTags.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedTags([])}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-400/35 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-200 hover:bg-rose-500/20 sm:px-2.5 sm:py-1 sm:text-[11px]"
            >
              <X className="h-3 w-3" />
              {selectedTags.length}
            </button>
          )}
          {query && (
            <span className="shrink-0 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-200 sm:px-3 sm:py-1 sm:text-xs">
              &ldquo;{query}&rdquo;
            </span>
          )}
        </div>
      </div>

      {/* 2-Column Mobile / 4-Column Desktop Visual Artwork Grid */}
      <section className="mt-3.5 sm:mt-6">
        {loading ? (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-52 animate-pulse rounded-xl border border-violet-500/15 bg-[#14172e]/70 sm:h-72 sm:rounded-2xl"
              />
            ))}
          </div>
        ) : visibleBots.length === 0 ? (
          <div className="cosmic-card rounded-2xl p-8 text-center sm:rounded-3xl sm:p-12">
            <p className="text-sm font-bold text-white sm:text-base">
              {activeTab === "favorites"
                ? "No favorite characters yet."
                : "No characters match all selected tags."}
            </p>
            <p className="mt-1 text-xs text-zinc-400 sm:text-sm">
              {activeTab === "favorites"
                ? "Tap the heart or bookmark icon on any character card to build your favorites shelf."
                : "Try removing one of the tag filters or create a character bot with that exact vibe."}
            </p>
            {selectedTags.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedTags([])}
                className="mt-4 rounded-xl border border-violet-400/30 bg-white/5 px-4 py-2 text-xs font-bold text-violet-200 hover:bg-white/10"
              >
                Clear Tag Filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-4">
            {visibleBots.map((bot) => (
              <CharacterCard key={bot.id} bot={bot} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
