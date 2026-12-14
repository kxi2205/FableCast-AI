import { BookOpen, ChevronDown, ChevronRight, Clapperboard, Feather, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CharacterCard } from "../components/CharacterCard";
import { useAuth } from "../context/AuthContext";
import { useReactions } from "../context/ReactionsContext";
import { api } from "../lib/api";
import type { CharacterCard as CharacterCardType, TropeStarter } from "../types";

const DEFAULT_TROPES: TropeStarter[] = [
  {
    id: "villainess",
    title: "Woke Up as the Villainess",
    short_title: "Villainess",
    badge: "Otome Isekai",
    tagline: "You open your eyes right before the royal banquet — and the male lead is already at your door.",
  },
  {
    id: "midnight_shrine",
    title: "Midnight Shrine Encounter",
    short_title: "Midnight Shrine",
    badge: "Fantasy",
    tagline: "Moonlight spills over the torii gates as a sharp-tongued guardian watches from the rooftop.",
  },
  {
    id: "enemies_to_lovers",
    title: "Enemies to Lovers",
    short_title: "Enemies to Lovers",
    badge: "Slow Burn",
    tagline: "A sudden storm forces you and your sharpest rival to share shelter until sunrise.",
  },
  {
    id: "secret_bodyguard",
    title: "Secret Bodyguard",
    short_title: "Bodyguard",
    badge: "Protective",
    tagline: "Rain lashes the penthouse glass as your assigned protector locks the door behind you.",
  },
  {
    id: "fake_dating",
    title: "Fake Dating at the Gala",
    short_title: "Fake Dating",
    badge: "Romance",
    tagline: "Ten minutes of pretending to be together — until neither of you wants to stop.",
  },
  {
    id: "rainy_classroom",
    title: "Rainy Classroom After School",
    short_title: "Rainy Classroom",
    badge: "Anime Slice",
    tagline: "Thunder rolls outside the empty classroom — and they drop their blazer over your shoulders.",
  },
];

const TROPE_ACCENTS: Record<string, string> = {
  villainess: "from-rose-500/20 via-fuchsia-500/15 to-violet-500/10 border-rose-400/30 hover:border-rose-400/60",
  midnight_shrine: "from-indigo-500/20 via-violet-500/15 to-cyan-500/10 border-indigo-400/30 hover:border-indigo-400/60",
  enemies_to_lovers: "from-amber-500/20 via-rose-500/15 to-fuchsia-500/10 border-amber-400/30 hover:border-amber-400/60",
  secret_bodyguard: "from-cyan-500/20 via-indigo-500/15 to-violet-500/10 border-cyan-400/30 hover:border-cyan-400/60",
  fake_dating: "from-fuchsia-500/20 via-pink-500/15 to-violet-500/10 border-fuchsia-400/30 hover:border-fuchsia-400/60",
  rainy_classroom: "from-sky-500/20 via-indigo-500/15 to-violet-500/10 border-sky-400/30 hover:border-sky-400/60",
};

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
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [bots, setBots] = useState<CharacterCardType[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"trending" | "newest" | "favorites">("trending");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagsExpanded, setTagsExpanded] = useState(false);
  const [castableOnly, setCastableOnly] = useState(false);
  const [tropes, setTropes] = useState<TropeStarter[]>(DEFAULT_TROPES);
  const [activeTrope, setActiveTrope] = useState<TropeStarter | null>(null);
  const [launchingBotId, setLaunchingBotId] = useState<string | null>(null);
  const [tropeError, setTropeError] = useState("");

  useEffect(() => {
    api
      .listTropeStarters()
      .then((list) => {
        if (list.length > 0) setTropes(list);
      })
      .catch(() => {});
  }, []);

  const handleLaunchTrope = async (botId: string) => {
    if (!activeTrope || launchingBotId) return;
    if (!user) {
      navigate("/auth");
      return;
    }
    setLaunchingBotId(botId);
    setTropeError("");
    try {
      const session = await api.createChat({
        character_id: botId,
        narrative_mode: user.default_narrative_mode || "split_scene",
        trope_id: activeTrope.id,
      });
      setActiveTrope(null);
      navigate(`/chat/${session.id}`);
    } catch (err) {
      setTropeError(err instanceof Error ? err.message : "Could not start scene.");
    } finally {
      setLaunchingBotId(null);
    }
  };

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

        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => setCastableOnly((v) => !v)}
            title="Story-Castable Only"
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition sm:gap-1.5 sm:px-3.5 sm:py-2 sm:text-xs ${
              castableOnly
                ? "border-amber-400/50 bg-amber-400/15 text-amber-200"
                : "border-violet-400/20 bg-[#14172e] text-zinc-300 hover:border-violet-400/45"
            }`}
          >
            <Clapperboard className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            <span className="sm:hidden">Castable</span>
            <span className="hidden sm:inline">Story-Castable Only</span>
          </button>
          <Link
            to="/stories"
            title="Recast a Story"
            className="hidden items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/10 px-4 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-400/20 sm:inline-flex"
          >
            <Feather className="h-3.5 w-3.5" />
            <span>Recast a Story</span>
          </Link>
        </div>
      </div>

      {/* V3: 1-Click Trope Starters — horizontal scroll on phones, 6-card strip on desktop */}
      <section className="mt-3 sm:mt-5">
        <div className="mb-1.5 flex items-center justify-between sm:mb-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-violet-200 sm:text-xs">
            <BookOpen className="h-3.5 w-3.5 text-fuchsia-300" />
            1-Click Scene Starters
          </span>
          <span className="text-[10px] text-zinc-400 sm:text-xs">
            Tap a trope → pick your lead
          </span>
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 sm:gap-2.5 sm:overflow-visible lg:grid-cols-6">
          {tropes.map((trope) => (
            <button
              key={trope.id}
              type="button"
              onClick={() => {
                setTropeError("");
                setActiveTrope(trope);
              }}
              className={`group flex min-w-[152px] shrink-0 flex-col justify-between rounded-2xl border bg-gradient-to-br p-2.5 text-left transition active:scale-[0.98] sm:min-w-0 sm:p-3 ${
                TROPE_ACCENTS[trope.id] ||
                "from-violet-500/20 to-indigo-500/10 border-violet-400/30 hover:border-violet-400/60"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="rounded-full bg-black/30 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-zinc-200">
                  {trope.badge}
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-white" />
              </div>
              <p className="mt-1.5 line-clamp-2 text-xs font-extrabold leading-snug text-white sm:text-[13px]">
                {trope.short_title}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Full-width unobstructed horizontal tab bar */}
      <div className="no-scrollbar mt-3 flex items-center gap-5 overflow-x-auto overflow-y-hidden border-b border-violet-500/15 sm:mt-6 sm:gap-6">
        {[
          { id: "trending" as const, label: "Trending Now", shortLabel: "Popular" },
          { id: "newest" as const, label: "Newest", shortLabel: "New" },
          { id: "favorites" as const, label: "My Favorites", shortLabel: "Saved" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`relative shrink-0 pb-2.5 text-xs font-bold transition sm:pb-3 sm:text-sm ${
              activeTab === t.id ? "text-white" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <span className="sm:hidden">{t.shortLabel}</span>
            <span className="hidden sm:inline">{t.label}</span>
            {activeTab === t.id && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400" />
            )}
          </button>
        ))}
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

      {/* 1-Click Trope Lead Picker Modal (bottom-sheet on phones, centered on desktop) */}
      {activeTrope && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setActiveTrope(null)}
        >
          <div
            className="cosmic-card flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-violet-400/30 bg-[#111428] sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-violet-500/15 px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="min-w-0">
                <span className="inline-block rounded-full bg-fuchsia-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-fuchsia-200">
                  {activeTrope.badge}
                </span>
                <h2 className="mt-1 text-base font-extrabold text-white sm:text-lg">
                  {activeTrope.title}
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                  {activeTrope.tagline}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTrope(null)}
                className="shrink-0 rounded-xl p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
              {tropeError && (
                <div className="mb-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {tropeError}
                </div>
              )}
              <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Choose your lead to step straight into the scene
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5">
                {bots.slice(0, 12).map((bot) => {
                  const busy = launchingBotId === bot.id;
                  return (
                    <button
                      key={bot.id}
                      type="button"
                      disabled={Boolean(launchingBotId)}
                      onClick={() => void handleLaunchTrope(bot.id)}
                      className="flex items-center gap-3 rounded-2xl border border-violet-400/20 bg-[#171b36] p-2.5 text-left transition hover:border-fuchsia-400/60 hover:bg-[#1e2347] active:scale-[0.99] disabled:opacity-50"
                    >
                      <img
                        src={bot.avatar_url}
                        alt={bot.name}
                        className="h-12 w-12 shrink-0 rounded-xl border border-white/15 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-extrabold text-white">{bot.name}</p>
                        <p className="line-clamp-1 text-[11px] text-zinc-400">
                          {busy ? "Entering scene..." : bot.tagline || "Tap to start scene"}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-violet-300" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
