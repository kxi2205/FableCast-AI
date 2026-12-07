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
    <div className="mx-auto w-full max-w-[1600px] px-3 py-3 sm:px-7 sm:py-6">
      <div className="flex items-center justify-between gap-2 sm:items-end sm:gap-4">
        <div className="min-w-0">
          <span className="hidden items-center gap-1.5 rounded-full border border-fuchsia-400/30 bg-fuchsia-500/15 px-3 py-1 text-[11px] font-bold text-fuchsia-200 sm:inline-flex">
            <ScrollText className="h-3.5 w-3.5" />
            Community Published Playthroughs
          </span>
          <h1 className="truncate text-lg font-extrabold text-white sm:mt-2.5 sm:text-3xl">
            <span className="sm:hidden">Reads</span>
            <span className="hidden sm:inline">Read Recast Story Runs &amp; Iconic Chats</span>
          </h1>
          <p className="mt-1 hidden text-sm text-zinc-400 sm:block">
            Discover what happened when readers dropped their favorite character bots into original
            stories and imported novels.
          </p>
        </div>

        <Link
          to="/stories"
          className="cosmic-glow-btn inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white sm:gap-2 sm:px-4 sm:py-2.5 sm:text-xs"
        >
          <Clapperboard className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          <span className="sm:hidden">Play</span>
          <span className="hidden sm:inline">Play &amp; Publish Your Own</span>
        </Link>
      </div>

      {/* Tabs + Sort */}
      <div className="mt-3 flex items-center justify-between gap-2 border-b border-violet-500/15 sm:mt-6 sm:flex-wrap sm:gap-4">
        <div className="no-scrollbar flex items-center gap-4 overflow-x-auto overflow-y-hidden sm:gap-6">
          {[
            { id: "all" as const, label: "All Reads", shortLabel: "All" },
            { id: "story_playthrough" as const, label: "Recast Stories", shortLabel: "Stories" },
            { id: "character_chat" as const, label: "Character Chats", shortLabel: "Chats" },
            { id: "saved" as const, label: "Saved", shortLabel: "Saved" },
            ...(user ? [{ id: "mine" as const, label: "My Published", shortLabel: "Mine" }] : []),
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
                <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400" />
              )}
            </button>
          ))}
        </div>

        <div className="pb-2 sm:pb-2.5">
          <CosmicSelect
            size="xs"
            className="min-w-[100px] sm:min-w-[140px]"
            ariaLabel="Sort playthroughs"
            value={sort}
            onChange={(val) => setSort(val as "popular" | "newest")}
            options={[
              { value: "popular", label: "Popular" },
              { value: "newest", label: "Newest" },
            ]}
          />
        </div>
      </div>

      <div className="mt-3.5 sm:mt-6">
        {loading ? (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-5 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-44 animate-pulse rounded-xl border border-violet-500/15 bg-[#14172e]/70 sm:h-52 sm:rounded-2xl"
              />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="cosmic-card rounded-2xl p-8 text-center sm:rounded-3xl sm:p-12">
            <ScrollText className="mx-auto h-7 w-7 text-violet-300 sm:h-8 sm:w-8" />
            <p className="mt-3 text-sm font-bold text-white sm:text-base">
              No published playthroughs yet.
            </p>
            <p className="mt-1 text-xs text-zinc-400 sm:text-sm">
              Open any Story Playthrough or Character Chat and click{" "}
              <strong className="text-violet-200">Publish</strong> to share it with the community!
            </p>
            <Link
              to="/stories"
              className="cosmic-glow-btn mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
            >
              Explore Stories →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-5 md:grid-cols-2">
            {visible.map((item) => {
              const liked = isLiked("playthrough", item.id);
              const saved = isBookmarked("playthrough", item.id);
              return (
                <Link
                  key={item.id}
                  to={`/playthroughs/${item.id}`}
                  className="cosmic-card cosmic-card-hover flex h-[182px] w-full min-w-0 flex-col justify-between overflow-hidden rounded-xl p-3 sm:h-[268px] sm:rounded-2xl sm:p-6"
                >
                  <div className="min-h-0 flex-1 overflow-hidden">
                    <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                      <span className="truncate rounded-full border border-violet-400/30 bg-violet-500/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-violet-200 sm:px-2.5 sm:text-[10px]">
                        {item.mode === "story_playthrough" ? "Story" : "Chat"}
                        <span className="hidden sm:inline">
                          {" "}
                          •{" "}
                          {item.mode === "story_playthrough"
                            ? item.story?.title || "Interactive Run"
                            : item.character?.name || "Character"}
                        </span>
                      </span>
                      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => handleToggle(e, item.id, "bookmark")}
                          aria-label="Bookmark read"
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
                          onClick={(e) => handleToggle(e, item.id, "like")}
                          aria-label="Like read"
                          className={`rounded-full border p-1 transition sm:p-1.5 ${
                            liked
                              ? "border-rose-400 bg-rose-500/80 text-white"
                              : "border-white/10 bg-white/5 text-zinc-300 hover:border-rose-400/50"
                          }`}
                        >
                          <Heart className={`h-3 w-3 sm:h-3.5 sm:w-3.5 ${liked ? "fill-white" : ""}`} />
                        </button>
                      </div>
                    </div>

                    <h2 className="mt-2 line-clamp-2 text-[13px] font-extrabold leading-snug text-white sm:mt-3 sm:text-lg">
                      {item.published_title}
                    </h2>
                    <p className="mt-0.5 truncate text-[10px] text-zinc-400 sm:text-xs">
                      @{item.author?.username || "player"}
                    </p>

                    {item.published_summary && (
                      <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-zinc-300 sm:mt-2 sm:text-sm sm:leading-relaxed">
                        {item.published_summary}
                      </p>
                    )}

                    {/* Cast Credits Preview (desktop only so mobile cards stay 2-up clean) */}
                    {item.cast_credits.length > 0 && (
                      <div className="mt-4 hidden flex-wrap gap-1.5 sm:flex">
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

                  <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2 text-[10px] text-zinc-400 sm:mt-5 sm:pt-3 sm:text-xs">
                    <div className="flex items-center gap-2 sm:gap-3.5">
                      <span className="inline-flex items-center gap-0.5 sm:gap-1">
                        <MessageCircle className="h-3 w-3 text-violet-300 sm:h-3.5 sm:w-3.5" />
                        {item.message_count}
                      </span>
                      <span className="inline-flex items-center gap-0.5 sm:gap-1">
                        <Eye className="h-3 w-3 text-cyan-300 sm:h-3.5 sm:w-3.5" />
                        {item.view_count}
                      </span>
                      <span className="inline-flex items-center gap-0.5 sm:gap-1">
                        <Heart className="h-3 w-3 text-rose-300 sm:h-3.5 sm:w-3.5" />
                        {item.like_count}
                      </span>
                    </div>
                    <span className="font-bold text-violet-300">
                      <span className="sm:hidden">Read →</span>
                      <span className="hidden sm:inline">Read Playthrough →</span>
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
