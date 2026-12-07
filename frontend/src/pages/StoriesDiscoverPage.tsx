import {
  Bookmark,
  BookOpen,
  BookUp,
  Clapperboard,
  Feather,
  Flame,
  Heart,
  Play,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CosmicSelect } from "../components/CosmicSelect";
import { useAuth } from "../context/AuthContext";
import { useReactions } from "../context/ReactionsContext";
import { api } from "../lib/api";
import type { StoryCard } from "../types";

const GENRES = ["all", "fantasy", "sci-fi", "romance", "mystery", "thriller", "historical", "drama"];

export function StoriesDiscoverPage() {
  const { user } = useAuth();
  const { reactions, isLiked, isBookmarked, toggle } = useReactions();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [stories, setStories] = useState<StoryCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"trending" | "newest" | "saved">("trending");
  const [genre, setGenre] = useState("all");

  const query = searchParams.get("q") || "";

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .discoverStories({
        q: query.trim() || undefined,
        genre,
        sort: tab === "newest" ? "newest" : "popular",
      })
      .then((res) => {
        if (active) setStories(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, genre, tab]);

  const savedIds = new Set([...reactions.liked_stories, ...reactions.bookmarked_stories]);
  const visible = tab === "saved" ? stories.filter((s) => savedIds.has(s.id)) : stories;

  const handleToggle = async (
    e: React.MouseEvent,
    id: string,
    reaction: "like" | "bookmark"
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      navigate("/auth");
      return;
    }
    const res = await toggle("story", id, reaction);
    if (res && reaction === "like" && typeof res.like_count === "number") {
      setStories((prev) =>
        prev.map((s) => (s.id === id ? { ...s, like_count: res.like_count! } : s))
      );
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] px-3 py-3 sm:px-7 sm:py-6">
      <div className="flex items-center justify-between gap-2 sm:items-end sm:gap-4">
        <div className="min-w-0">
          <span className="hidden items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[11px] font-bold text-amber-200 sm:inline-flex">
            <Clapperboard className="h-3.5 w-3.5" />
            Interactive Story Casting
          </span>
          <h1 className="truncate text-lg font-extrabold text-white sm:mt-2.5 sm:text-3xl">
            <span className="sm:hidden">Stories</span>
            <span className="hidden sm:inline">Pick a Story. Recast Any Role.</span>
          </h1>
          <p className="mt-1 hidden max-w-2xl text-sm text-zinc-400 sm:block">
            Slot any Character Bot from across Fablecast AI into a story&apos;s Male Lead, Female
            Lead, or Supporting roles—or leave slots open to play with the author&apos;s defaults.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <Link
            to={user ? "/stories/import" : "/auth"}
            title="Import Book / Novel"
            className="inline-flex items-center gap-1 rounded-xl border border-violet-400/30 bg-[#14172e] px-2.5 py-1.5 text-[11px] font-bold text-violet-100 transition hover:border-violet-400/60 sm:gap-1.5 sm:px-4 sm:py-2.5 sm:text-xs"
          >
            <BookUp className="h-3.5 w-3.5 text-violet-300 sm:h-4 sm:w-4" />
            <span className="sm:hidden">Import</span>
            <span className="hidden sm:inline">Import Book / Novel</span>
          </Link>
          <Link
            to={user ? "/stories/new" : "/auth"}
            title="Write & Publish Story"
            className="cosmic-glow-btn inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white sm:gap-1.5 sm:px-4 sm:py-2.5 sm:text-xs"
          >
            <Feather className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="sm:hidden">Write</span>
            <span className="hidden sm:inline">Write &amp; Publish Story</span>
          </Link>
        </div>
      </div>

      {/* Tabs + Compact Genre Dropdown on Mobile / Chips on Desktop */}
      <div className="mt-3 flex items-center justify-between gap-2 border-b border-violet-500/15 pb-2.5 sm:mt-6 sm:flex-wrap sm:gap-4 sm:pb-3">
        <div className="flex items-center gap-4 sm:gap-6">
          {[
            { id: "trending" as const, label: "Trending Stories", shortLabel: "Popular" },
            { id: "newest" as const, label: "Newest", shortLabel: "New" },
            { id: "saved" as const, label: "My Favorites", shortLabel: "Saved" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative pb-1.5 text-xs font-bold transition sm:pb-2 sm:text-sm ${
                tab === t.id ? "text-white" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <span className="sm:hidden">{t.shortLabel}</span>
              <span className="hidden sm:inline">{t.label}</span>
              {tab === t.id && (
                <span className="absolute bottom-[-11px] left-0 right-0 h-0.5 rounded-full bg-gradient-to-r from-amber-300 to-violet-400 shadow-[0_0_10px_#a855f7] sm:bottom-[-13px]" />
              )}
            </button>
          ))}
        </div>

        {/* Mobile Genre Dropdown */}
        <div className="sm:hidden">
          <CosmicSelect
            size="xs"
            className="min-w-[104px]"
            ariaLabel="Filter genre"
            value={genre}
            onChange={setGenre}
            options={GENRES.map((g) => ({
              value: g,
              label: g === "all" ? "All Genres" : g.charAt(0).toUpperCase() + g.slice(1),
            }))}
          />
        </div>

        {/* Desktop Genre Chips */}
        <div className="hidden flex-wrap gap-1.5 sm:flex">
          {GENRES.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGenre(g)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold capitalize transition ${
                genre === g
                  ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white"
                  : "border border-violet-400/20 bg-[#14172e] text-zinc-300 hover:border-violet-400/50"
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Stories Grid — 2 side-by-side compact cards on mobile! */}
      <div className="mt-3.5 sm:mt-6">
        {loading ? (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-5 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-44 animate-pulse rounded-xl border border-violet-500/15 bg-[#14172e]/70 sm:h-56 sm:rounded-2xl"
              />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="cosmic-card rounded-2xl p-8 text-center sm:rounded-3xl sm:p-12">
            <p className="text-sm font-bold text-white">No stories found.</p>
            <Link
              to={user ? "/stories/new" : "/auth"}
              className="cosmic-glow-btn mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
            >
              <Feather className="h-3.5 w-3.5" />
              Write the first one
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-5 md:grid-cols-2">
            {visible.map((story) => {
              const liked = isLiked("story", story.id);
              const saved = isBookmarked("story", story.id);
              return (
                <Link
                  key={story.id}
                  to={`/stories/${story.id}`}
                  className="cosmic-card cosmic-card-hover group flex flex-col justify-between rounded-xl p-3 sm:rounded-2xl sm:p-6"
                >
                  <div>
                    <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1 sm:gap-2">
                        {story.is_featured && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white sm:gap-1 sm:px-2.5 sm:text-[10px]">
                            <Flame className="h-2.5 w-2.5 text-amber-300 sm:h-3 sm:w-3" />
                            <span className="hidden sm:inline">Featured</span>
                          </span>
                        )}
                        <span className="truncate rounded-full border border-violet-400/30 bg-violet-500/15 px-2 py-0.5 text-[9px] font-bold capitalize text-violet-200 sm:px-2.5 sm:text-[11px]">
                          {story.genre}
                        </span>
                        {story.source_type === "imported" && (
                          <span className="hidden rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-bold text-cyan-200 sm:inline">
                            Imported Book
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => handleToggle(e, story.id, "bookmark")}
                          aria-label="Bookmark story"
                          className={`rounded-full border p-1 transition sm:p-1.5 ${
                            saved
                              ? "border-violet-400 bg-violet-600/80 text-white"
                              : "border-white/10 bg-white/5 text-zinc-300 hover:border-violet-400/50"
                          }`}
                        >
                          <Bookmark className={`h-3 w-3 sm:h-3.5 sm:w-3.5 ${saved ? "fill-white" : ""}`} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleToggle(e, story.id, "like")}
                          aria-label="Like story"
                          className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold transition sm:gap-1 sm:px-2.5 sm:py-1 sm:text-[11px] ${
                            liked
                              ? "border-rose-400 bg-rose-500/25 text-rose-100"
                              : "border-white/10 bg-white/5 text-zinc-300 hover:border-rose-400/50"
                          }`}
                        >
                          <Heart className={`h-2.5 w-2.5 sm:h-3 sm:w-3 ${liked ? "fill-rose-400 text-rose-400" : ""}`} />
                          {story.like_count}
                        </button>
                      </div>
                    </div>

                    <h2 className="mt-2 line-clamp-2 text-[13px] font-extrabold leading-snug text-white group-hover:text-violet-200 sm:mt-3 sm:text-xl">
                      {story.title}
                    </h2>
                    <p className="mt-0.5 truncate text-[10px] text-zinc-400 sm:text-xs">
                      @{story.author?.username || "author"} •{" "}
                      <span className="inline-flex items-center gap-0.5 sm:gap-1">
                        <BookOpen className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                        {story.chapter_count} ch
                      </span>
                      <span className="hidden sm:inline"> • {story.play_count} runs</span>
                    </p>
                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-zinc-300 sm:mt-2.5 sm:line-clamp-3 sm:text-sm sm:leading-relaxed">
                      {story.synopsis}
                    </p>

                    {story.roles.length > 0 && (
                      <div className="mt-4 hidden flex-wrap gap-1.5 sm:flex">
                        {story.roles.slice(0, 4).map((r) => (
                          <span
                            key={r.id}
                            className="inline-flex items-center gap-1 rounded-full border border-violet-400/20 bg-[#0e1022] px-2.5 py-1 text-[11px] text-zinc-200"
                          >
                            <Users className="h-3 w-3 text-amber-300" />
                            <strong>{r.role_name}:</strong> {r.character_name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2 text-[10px] sm:mt-5 sm:pt-3.5 sm:text-xs">
                    <span className="inline-flex items-center gap-1 text-zinc-400">
                      <Users className="h-3 w-3 text-amber-300 sm:hidden" />
                      {story.roles.filter((r) => r.is_recastable).length}
                      <span className="hidden sm:inline"> recastable</span> roles
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-amber-300 group-hover:text-amber-200">
                      <Play className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                      <span className="sm:hidden">Play</span>
                      <span className="hidden sm:inline">Open Casting Lobby →</span>
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
