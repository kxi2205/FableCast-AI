import {
  Bookmark,
  Clapperboard,
  Eye,
  Heart,
  MessageCircle,
  ScrollText,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CosmicSelect } from "../components/CosmicSelect";
import { useAuth } from "../context/AuthContext";
import { useReactions } from "../context/ReactionsContext";
import { api } from "../lib/api";
import type { PublishedPlaythroughCard } from "../types";

export function PlaythroughsPage() {
  const { user } = useAuth();
  const { reactions, isLiked, isBookmarked, toggle } = useReactions();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [items, setItems] = useState<PublishedPlaythroughCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<
    "all" | "story_playthrough" | "character_chat" | "saved" | "mine"
  >("all");
  const [sort, setSort] = useState<"newest" | "popular">("popular");

  const query = searchParams.get("q") || "";

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .listPlaythroughs({
        q: query.trim() || undefined,
        mode: tab === "story_playthrough" || tab === "character_chat" ? tab : "all",
        sort,
      })
      .then((res) => {
        if (active) setItems(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, tab, sort]);

  const savedIds = new Set([...reactions.bookmarked_playthroughs, ...reactions.liked_playthroughs]);
  const visible =
    tab === "saved"
      ? items.filter((i) => savedIds.has(i.id))
      : tab === "mine" && user
        ? items.filter((i) => i.author?.id === user.id)
        : items;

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
    const res = await toggle("playthrough", id, reaction);
    if (res && reaction === "like" && typeof res.like_count === "number") {
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, like_count: res.like_count! } : item))
      );
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-fuchsia-400/30 bg-fuchsia-500/15 px-3 py-1 text-[11px] font-bold text-fuchsia-200">
            <ScrollText className="h-3.5 w-3.5" />
            Community Published Playthroughs
          </span>
          <h1 className="mt-2.5 text-2xl font-extrabold text-white sm:text-3xl">
            Read Recast Story Runs &amp; Iconic Chats
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Discover what happened when readers dropped their favorite character bots into original
            stories and imported novels.
          </p>
        </div>

        <Link
          to="/stories"
          className="cosmic-glow-btn inline-flex items-center gap-2 self-start rounded-xl px-4 py-2.5 text-xs font-bold text-white"
        >
          <Clapperboard className="h-4 w-4" />
          Play &amp; Publish Your Own
        </Link>
      </div>

      {/* Tabs + Sort */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-b border-violet-500/15 pb-3">
        <div className="flex flex-wrap items-center gap-6">
          {[
            { id: "all" as const, label: "All Reads" },
            { id: "story_playthrough" as const, label: "Recast Stories" },
            { id: "character_chat" as const, label: "Character Chats" },
            { id: "saved" as const, label: "Saved" },
            ...(user ? [{ id: "mine" as const, label: "My Published" }] : []),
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
                <span className="absolute bottom-[-13px] left-0 right-0 h-0.5 rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400 shadow-[0_0_10px_#a855f7]" />
              )}
            </button>
          ))}
        </div>

        <CosmicSelect
          size="xs"
          className="min-w-[140px]"
          ariaLabel="Sort playthroughs"
          value={sort}
          onChange={(val) => setSort(val as "popular" | "newest")}
          options={[
            { value: "popular", label: "Most Popular" },
            { value: "newest", label: "Newest" },
          ]}
        />
      </div>

      <div className="mt-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-52 animate-pulse rounded-2xl border border-violet-500/15 bg-[#14172e]/70"
              />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="cosmic-card rounded-3xl p-12 text-center">
            <ScrollText className="mx-auto h-8 w-8 text-violet-300" />
            <p className="mt-3 text-base font-bold text-white">No published playthroughs yet.</p>
            <p className="mt-1 text-sm text-zinc-400">
              Open any Story Playthrough or Character Chat and click{" "}
              <strong className="text-violet-200">Publish Playthrough</strong> to share it with the
              community!
            </p>
            <Link
              to="/stories"
              className="cosmic-glow-btn mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
            >
              Explore Stories →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {visible.map((item) => {
              const liked = isLiked("playthrough", item.id);
              const saved = isBookmarked("playthrough", item.id);
              return (
                <Link
                  key={item.id}
                  to={`/playthroughs/${item.id}`}
                  className="cosmic-card cosmic-card-hover flex flex-col justify-between rounded-2xl p-6"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full border border-violet-400/30 bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-200">
                        {item.mode === "story_playthrough"
                          ? `Story • ${item.story?.title || "Interactive Run"}`
                          : `Chat • ${item.character?.name || "Character"}`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => handleToggle(e, item.id, "bookmark")}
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
                          onClick={(e) => handleToggle(e, item.id, "like")}
                          className={`rounded-full border p-1.5 transition ${
                            liked
                              ? "border-rose-400 bg-rose-500/80 text-white"
                              : "border-white/10 bg-white/5 text-zinc-300 hover:border-rose-400/50"
                          }`}
                        >
                          <Heart className={`h-3.5 w-3.5 ${liked ? "fill-white" : ""}`} />
                        </button>
                      </div>
                    </div>

                    <h2 className="mt-3 text-lg font-extrabold text-white">
                      {item.published_title}
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Directed by @{item.author?.username || "player"}
                    </p>

                    {item.published_summary && (
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-zinc-300">
                        {item.published_summary}
                      </p>
                    )}

                    {/* Cast Credits Preview */}
                    {item.cast_credits.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {item.cast_credits.slice(0, 4).map((c) => (
                          <span
                            key={c.role_id}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                              c.is_recast
                                ? "border-amber-400/35 bg-amber-400/10 text-amber-100"
                                : "border-white/10 bg-white/5 text-zinc-300"
                            }`}
                          >
                            <img
                              src={c.avatar_url}
                              alt={c.active_name}
                              className="h-4 w-4 rounded-full object-cover"
                            />
                            <strong>{c.active_name}</strong>
                            <span className="opacity-70">as {c.role_name}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-zinc-400">
                    <div className="flex items-center gap-3.5">
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle className="h-3.5 w-3.5 text-violet-300" />
                        {item.message_count} beats
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3.5 w-3.5 text-cyan-300" />
                        {item.view_count}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Heart className="h-3.5 w-3.5 text-rose-300" />
                        {item.like_count}
                      </span>
                    </div>
                    <span className="font-bold text-violet-300">Read Playthrough →</span>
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
