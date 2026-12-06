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
    <div className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[11px] font-bold text-amber-200">
            <Clapperboard className="h-3.5 w-3.5" />
            Interactive Story Casting
          </span>
          <h1 className="mt-2.5 text-2xl font-extrabold text-white sm:text-3xl">
            Pick a Story. Recast Any Role.
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">
            Slot any Character Bot from across Fablecast AI into a story&apos;s Male Lead, Female
            Lead, or Supporting roles—or leave slots open to play with the author&apos;s defaults.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to={user ? "/stories/import" : "/auth"}
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/30 bg-[#14172e] px-4 py-2.5 text-xs font-bold text-violet-100 transition hover:border-violet-400/60"
          >
            <BookUp className="h-4 w-4 text-violet-300" />
            Import Book / Novel
          </Link>
          <Link
            to={user ? "/stories/new" : "/auth"}
            className="cosmic-glow-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white"
          >
            <Feather className="h-4 w-4" />
            Write &amp; Publish Story
          </Link>
        </div>
      </div>

      {/* Tabs + Genre Chips */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-b border-violet-500/15 pb-3">
        <div className="flex items-center gap-6">
          {[
            { id: "trending" as const, label: "Trending Stories" },
            { id: "newest" as const, label: "Newest" },
            { id: "saved" as const, label: "My Favorites" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative pb-2 text-sm font-bold transition ${
                tab === t.id ? "text-white" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {t.label}
              {tab === t.id && (
                <span className="absolute bottom-[-13px] left-0 right-0 h-0.5 rounded-full bg-gradient-to-r from-amber-300 to-violet-400 shadow-[0_0_10px_#a855f7]" />
              )}
            </button>
          ))}
        </div>

        <div className="flex w-full flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:w-auto sm:flex-wrap sm:overflow-visible">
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

      {/* Stories Grid */}
      <div className="mt-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-56 animate-pulse rounded-2xl border border-violet-500/15 bg-[#14172e]/70"
              />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="cosmic-card rounded-3xl p-12 text-center">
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
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {visible.map((story) => {
              const liked = isLiked("story", story.id);
              const saved = isBookmarked("story", story.id);
              return (
                <Link
                  key={story.id}
                  to={`/stories/${story.id}`}
                  className="cosmic-card cosmic-card-hover group flex flex-col justify-between rounded-2xl p-6"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {story.is_featured && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                            <Flame className="h-3 w-3 text-amber-300" />
                            Featured
                          </span>
                        )}
                        <span className="rounded-full border border-violet-400/30 bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-bold capitalize text-violet-200">
                          {story.genre}
                        </span>
                        {story.source_type === "imported" && (
                          <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                            Imported Book
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => handleToggle(e, story.id, "bookmark")}
                          className={`rounded-full border p-1.5 transition ${
                            saved
                              ? "border-violet-400 bg-violet-600/80 text-white"
                              : "border-white/10 bg-white/5 text-zinc-300 hover:border-violet-400/50"
                          }`}
                        >
                          <Bookmark className={`h-3.5 w-3.5 ${saved ? "fill-white" : ""}`} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleToggle(e, story.id, "like")}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                            liked
                              ? "border-rose-400 bg-rose-500/25 text-rose-100"
                              : "border-white/10 bg-white/5 text-zinc-300 hover:border-rose-400/50"
                          }`}
                        >
                          <Heart className={`h-3 w-3 ${liked ? "fill-rose-400 text-rose-400" : ""}`} />
                          {story.like_count}
                        </button>
                      </div>
                    </div>

                    <h2 className="mt-3 text-xl font-extrabold text-white group-hover:text-violet-200">
                      {story.title}
                    </h2>
                    <p className="text-xs text-zinc-400">
                      by @{story.author?.username || "author"} •{" "}
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="h-3 w-3" />
                        {story.chapter_count} ch • {story.play_count} runs
                      </span>
                    </p>
                    <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-zinc-300">
                      {story.synopsis}
                    </p>

                    {story.roles.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-1.5">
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

                  <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3.5 text-xs">
                    <span className="text-zinc-400">
                      {story.roles.filter((r) => r.is_recastable).length} recastable role(s)
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-amber-300 group-hover:text-amber-200">
                      <Play className="h-3.5 w-3.5" />
                      Open Casting Lobby →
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
