import {
  Bookmark,
  BookOpen,
  BookUp,
  Clapperboard,
  Feather,
  Flame,
  Heart,
  Play,
  Search,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useReactions } from "../context/ReactionsContext";
import { api } from "../lib/api";
import type { StoryCard } from "../types";

export function StoriesDiscoverPage() {
  const { user } = useAuth();
  const { reactions, isLiked, isBookmarked, toggle } = useReactions();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [stories, setStories] = useState<StoryCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"trending" | "newest" | "saved">("trending");
  const [genreQuery, setGenreQuery] = useState("");
  const [debouncedGenre, setDebouncedGenre] = useState("");

  const query = searchParams.get("q") || "";

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedGenre(genreQuery.trim());
    }, 200);
    return () => clearTimeout(timer);
  }, [genreQuery]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .discoverStories({
        q: query.trim() || undefined,
        genre: debouncedGenre || undefined,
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
  }, [query, debouncedGenre, tab]);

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

        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          {/* Search any genre or tag — placed in header so it never crowds the tab slider */}
          <div className="relative w-[165px] shrink-0 sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={genreQuery}
              onChange={(e) => setGenreQuery(e.target.value)}
              placeholder="Search genre or tag..."
              aria-label="Search genre or tag"
              className="w-full rounded-full border border-violet-400/25 bg-[#14172e] py-1.5 pl-8 pr-7 text-[11px] text-white placeholder-zinc-400 outline-none transition focus:border-violet-400/70 sm:py-2 sm:text-xs"
            />
            {genreQuery && (
              <button
                type="button"
                onClick={() => setGenreQuery("")}
                aria-label="Clear genre search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-zinc-400 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <Link
            to={user ? "/stories/import" : "/auth"}
            title="Import Book / Novel"
            className="hidden items-center gap-1.5 rounded-xl border border-violet-400/30 bg-[#14172e] px-3.5 py-2 text-xs font-bold text-violet-100 transition hover:border-violet-400/60 sm:inline-flex"
          >
            <BookUp className="h-4 w-4 text-violet-300" />
            <span>Import Book / Novel</span>
          </Link>
          <Link
            to={user ? "/stories/new" : "/auth"}
            title="Write & Publish Story"
            className="cosmic-glow-btn hidden items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white sm:inline-flex"
          >
            <Feather className="h-4 w-4" />
            <span>Write &amp; Publish Story</span>
          </Link>
        </div>
      </div>

      {/* Full-width unobstructed horizontal tab bar */}
      <div className="no-scrollbar mt-3 flex items-center gap-5 overflow-x-auto overflow-y-hidden border-b border-violet-500/15 sm:mt-6 sm:gap-6">
        {[
          { id: "trending" as const, label: "Trending Stories", shortLabel: "Popular" },
          { id: "newest" as const, label: "Newest", shortLabel: "New" },
          { id: "saved" as const, label: "My Favorites", shortLabel: "Saved" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`relative shrink-0 pb-2.5 text-xs font-bold transition sm:pb-3 sm:text-sm ${
              tab === t.id ? "text-white" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <span className="sm:hidden">{t.shortLabel}</span>
            <span className="hidden sm:inline">{t.label}</span>
            {tab === t.id && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-gradient-to-r from-amber-300 to-violet-400" />
            )}
          </button>
        ))}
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
                  className="cosmic-card cosmic-card-hover group flex h-[192px] w-full min-w-0 flex-col justify-between overflow-hidden rounded-xl p-3 sm:h-[296px] sm:rounded-2xl sm:p-6"
                >
                  <div className="min-h-0 flex-1 overflow-hidden">
                    <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden sm:gap-2">
                        <span className="truncate rounded-full border border-violet-400/30 bg-violet-500/15 px-2 py-0.5 text-[9px] font-bold capitalize text-violet-200 sm:px-2.5 sm:text-[11px]">
                          {story.genre}
                        </span>
                        {story.source_type === "imported" && (
                          <span className="hidden shrink-0 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-bold text-cyan-200 sm:inline">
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
                      <div className="mt-3.5 hidden max-h-[58px] flex-wrap gap-1.5 overflow-hidden sm:flex">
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

                  <div className="mt-2 flex shrink-0 items-center justify-between gap-1.5 border-t border-white/10 pt-2 text-[10px] sm:mt-4 sm:pt-3.5 sm:text-xs">
                    <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                      <span className="inline-flex items-center gap-1 text-zinc-400">
                        <Users className="h-3 w-3 text-amber-300 sm:hidden" />
                        {story.roles.filter((r) => r.is_recastable).length}
                        <span className="hidden sm:inline"> recastable</span> roles
                      </span>
                      {story.is_featured && (
                        <span
                          title="Featured Story"
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white sm:gap-1 sm:px-2 sm:text-[10px]"
                        >
                          <Flame className="h-2.5 w-2.5 text-amber-300 sm:h-3 sm:w-3" />
                          <span className="hidden sm:inline">Featured</span>
                        </span>
                      )}
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 font-bold text-amber-300 group-hover:text-amber-200">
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
