import { BookOpen, BookUp, Clapperboard, Feather, Play, Search, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import type { StoryCard } from "../types";

const GENRES = ["all", "fantasy", "sci-fi", "romance", "mystery", "thriller", "historical", "drama"];

export function StoriesDiscoverPage() {
  const { user } = useAuth();
  const [stories, setStories] = useState<StoryCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("all");

  useEffect(() => {
    let active = true;
    setLoading(true);
    const timer = setTimeout(() => {
      api
        .discoverStories({ q: query.trim() || undefined, genre })
        .then((res) => {
          if (active) setStories(res);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, genre]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <section className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-[#12121c] p-7 sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-200">
            <Clapperboard className="h-3.5 w-3.5" />
            Interactive Story Casting
          </span>
          <h1 className="mt-3 text-3xl font-extrabold text-white">
            Pick a Story. Recast Any Role.
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-zinc-400">
            Drop any Character Bot from across Fablecast AI into a story&apos;s Male Lead, Female
            Lead, or Supporting roles—or leave slots open to play with the author&apos;s default cast.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to={user ? "/stories/import" : "/auth"}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-semibold text-zinc-100 transition hover:bg-white/10"
          >
            <BookUp className="h-4 w-4 text-violet-300" />
            Import Book / Novel
          </Link>
          <Link
            to={user ? "/stories/new" : "/auth"}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-zinc-950 transition hover:bg-amber-300"
          >
            <Feather className="h-4 w-4" />
            Write &amp; Publish a Story
          </Link>
        </div>
      </section>

      {/* Search & Genre Chips */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search stories by title or plot..."
            className="w-full rounded-xl border border-white/10 bg-[#12121c] py-2.5 pl-10 pr-4 text-sm text-white placeholder-zinc-500 outline-none focus:border-violet-500"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {GENRES.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGenre(g)}
              className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition ${
                genre === g
                  ? "bg-violet-600 text-white"
                  : "border border-white/10 bg-[#12121c] text-zinc-400 hover:text-white"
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
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[1, 2].map((i) => (
              <div key={i} className="h-56 animate-pulse rounded-2xl bg-[#12121c]" />
            ))}
          </div>
        ) : stories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center">
            <p className="text-sm font-semibold text-zinc-300">No stories found yet.</p>
            <Link
              to={user ? "/stories/new" : "/auth"}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white"
            >
              <Feather className="h-3.5 w-3.5" />
              Be the first to publish one
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {stories.map((story) => (
              <Link
                key={story.id}
                to={`/stories/${story.id}`}
                className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#12121c] p-6 transition hover:border-amber-400/40 hover:bg-[#161624]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-violet-200">
                      {story.genre}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                      <BookOpen className="h-3.5 w-3.5" />
                      {story.chapter_count} ch • {story.play_count} runs
                    </span>
                  </div>

                  <h2 className="mt-3 text-xl font-extrabold text-white group-hover:text-amber-200">
                    {story.title}
                  </h2>
                  <p className="text-xs text-zinc-500">
                    by @{story.author?.username || "author"}
                  </p>
                  <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-zinc-300">
                    {story.synopsis}
                  </p>

                  {/* Castable Roles Preview */}
                  {story.roles.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {story.roles.slice(0, 4).map((r) => (
                        <span
                          key={r.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1 text-[11px] text-zinc-300"
                        >
                          <Users className="h-3 w-3 text-amber-300" />
                          <strong className="text-white">{r.role_name}:</strong> {r.character_name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-white/5 pt-3.5 text-xs">
                  <span className="text-zinc-400">
                    {story.roles.filter((r) => r.is_recastable).length} recastable role(s)
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-amber-300 group-hover:text-amber-200">
                    <Play className="h-3.5 w-3.5" />
                    Open Casting Lobby →
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
