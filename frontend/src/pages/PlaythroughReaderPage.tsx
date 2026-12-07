import {
  ArrowLeft,
  Bookmark,
  Clapperboard,
  Eye,
  Heart,
  Share2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AdSlot } from "../components/AdSlot";
import { BookAffiliateCard } from "../components/BookAffiliateCard";
import { ChatBubble } from "../components/ChatBubble";
import { ShareModal } from "../components/ShareModal";
import { useAuth } from "../context/AuthContext";
import { useReactions } from "../context/ReactionsContext";
import { api } from "../lib/api";
import type { ChatMessage, PublishedPlaythroughDetail } from "../types";

export function PlaythroughReaderPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { isLiked, isBookmarked, toggle } = useReactions();
  const navigate = useNavigate();

  const [item, setItem] = useState<PublishedPlaythroughDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api
      .getPlaythrough(id)
      .then(setItem)
      .catch((err) => setError(err instanceof Error ? err.message : "Playthrough not found."))
      .finally(() => setLoading(false));
  }, [id]);

  const handleToggle = async (reaction: "like" | "bookmark") => {
    if (!item) return;
    if (!user) {
      navigate("/auth");
      return;
    }
    const res = await toggle("playthrough", item.id, reaction);
    if (res && reaction === "like" && typeof res.like_count === "number") {
      setItem((prev) => (prev ? { ...prev, like_count: res.like_count! } : prev));
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1600px] px-4 py-10 sm:px-7">
        <div className="h-[70vh] animate-pulse rounded-3xl bg-[#14172e]/70" />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-lg font-bold text-white">{error || "Playthrough not found"}</p>
        <Link to="/playthroughs" className="mt-3 inline-block text-sm text-violet-300 hover:underline">
          ← Back to Community Reads
        </Link>
      </div>
    );
  }

  const liked = isLiked("playthrough", item.id);
  const saved = isBookmarked("playthrough", item.id);
  const isStory = item.mode === "story_playthrough";
  const castByRole = new Map(item.cast_credits.map((c, idx) => [c.role_id, { c, idx }]));
  const castByName = new Map(
    item.cast_credits.map((c, idx) => [c.active_name.toLowerCase(), { c, idx }])
  );

  const defaultAvatar =
    item.character?.avatar_url ||
    `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(
      item.character?.name || item.published_title
    )}&backgroundColor=1e1b4b`;

  const resolveActor = (msg: ChatMessage) => {
    if (!isStory) return { avatar: defaultAvatar, roleBadge: undefined, colorIndex: 0 };
    const hit =
      (msg.role_id ? castByRole.get(msg.role_id) : undefined) ||
      castByName.get(msg.speaker_name.toLowerCase());
    if (hit) {
      return {
        avatar: hit.c.avatar_url,
        roleBadge: hit.c.role_name,
        colorIndex: hit.idx,
      };
    }
    return {
      avatar: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(msg.speaker_name)}&backgroundColor=1e1b4b`,
      roleBadge: undefined,
      colorIndex: 0,
    };
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] px-3 py-3 sm:px-7 sm:py-6">
      <Link
        to="/playthroughs"
        className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white sm:mb-4"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Reads
      </Link>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        {/* Main Reader Column */}
        <div className="space-y-3.5 sm:space-y-5 lg:col-span-8">
          <div className="cosmic-card rounded-2xl p-4 sm:rounded-3xl sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
              <span className="max-w-[60%] truncate rounded-full border border-violet-400/35 bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-bold text-violet-200 sm:max-w-none sm:px-3 sm:text-[11px]">
                {isStory
                  ? `Recast • ${item.story?.title}`
                  : `Chat • ${item.character?.name}`}
              </span>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => handleToggle("like")}
                  title={liked ? "Unlike" : "Like"}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition sm:gap-1.5 sm:px-3 sm:text-xs ${
                    liked
                      ? "border-rose-400 bg-rose-500/25 text-rose-100"
                      : "border-white/15 bg-white/5 text-zinc-200 hover:border-rose-400/50"
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${liked ? "fill-rose-400 text-rose-400" : ""}`} />
                  {item.like_count}
                </button>
                <button
                  type="button"
                  onClick={() => handleToggle("bookmark")}
                  title={saved ? "Saved" : "Save"}
                  className={`inline-flex items-center gap-1 rounded-full border p-1.5 text-xs font-semibold transition sm:gap-1.5 sm:px-3 sm:py-1 ${
                    saved
                      ? "border-violet-400 bg-violet-500/25 text-violet-100"
                      : "border-white/15 bg-white/5 text-zinc-200 hover:border-violet-400/50"
                  }`}
                >
                  <Bookmark className={`h-3.5 w-3.5 ${saved ? "fill-violet-300" : ""}`} />
                  <span className="hidden sm:inline">{saved ? "Saved" : "Save"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  title="Share"
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 p-1.5 text-xs font-semibold text-zinc-200 transition hover:border-violet-400/50 hover:bg-white/10 sm:gap-1.5 sm:px-3 sm:py-1"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Share</span>
                </button>
              </div>
            </div>

            <h1 className="mt-2.5 text-xl font-extrabold leading-tight text-white sm:mt-3 sm:text-3xl">
              {item.published_title}
            </h1>
            <p className="mt-1 flex items-center gap-2 text-[11px] text-zinc-400 sm:gap-3 sm:text-xs">
              <span>by @{item.author?.username || "player"}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Eye className="h-3.5 w-3.5 text-cyan-300" />
                {item.view_count} views
              </span>
            </p>
            {item.published_summary && (
              <p className="mt-2 text-xs leading-relaxed text-zinc-300 sm:mt-3 sm:text-sm">
                {item.published_summary}
              </p>
            )}
          </div>

          {/* Clean Transcript Bubbles */}
          <div className="cosmic-card space-y-3 rounded-2xl p-3 sm:space-y-4 sm:rounded-3xl sm:p-7">
            {item.messages.map((msg) => {
              const actor = resolveActor(msg);
              return (
                <ChatBubble
                  key={msg.id}
                  message={msg}
                  characterAvatar={actor.avatar}
                  roleBadge={actor.roleBadge}
                  colorIndex={actor.colorIndex}
                />
              );
            })}
          </div>
        </div>

        {/* Right Cast Credits & Remix Sidebar */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="cosmic-card rounded-3xl p-5 space-y-4 sticky top-20">
            <h2 className="inline-flex items-center gap-2 text-sm font-extrabold text-white">
              <Clapperboard className="h-4 w-4 text-amber-300" />
              Cast &amp; Credits
            </h2>

            {item.cast_credits.length > 0 ? (
              <div className="space-y-2.5">
                {item.cast_credits.map((c) => (
                  <div
                    key={c.role_id}
                    className="flex items-center gap-3 rounded-2xl border border-violet-400/20 bg-[#0f1224] p-3"
                  >
                    <img
                      src={c.avatar_url}
                      alt={c.active_name}
                      className="h-10 w-10 rounded-xl border border-white/10 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {c.character_bot_id ? (
                          <Link
                            to={`/characters/${c.character_bot_id}`}
                            className="truncate text-xs font-bold text-white hover:text-violet-300"
                          >
                            {c.active_name}
                          </Link>
                        ) : (
                          <span className="truncate text-xs font-bold text-white">
                            {c.active_name}
                          </span>
                        )}
                        {c.is_recast && (
                          <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                            Recast
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-400">
                        as <strong>{c.role_name}</strong>
                        {c.bot_creator_username ? ` • bot by @${c.bot_creator_username}` : ""}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : item.character ? (
              <Link
                to={`/characters/${item.character.id}`}
                className="flex items-center gap-3 rounded-2xl border border-violet-400/20 bg-[#0f1224] p-3 hover:border-violet-400/50"
              >
                <img
                  src={defaultAvatar}
                  alt={item.character.name}
                  className="h-11 w-11 rounded-xl object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-white">{item.character.name}</p>
                  <p className="truncate text-xs text-zinc-400">{item.character.tagline}</p>
                </div>
              </Link>
            ) : null}

            {item.story ? (
              <Link
                to={`/stories/${item.story.id}`}
                className="cosmic-glow-btn flex w-full items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold text-white"
              >
                Recast &amp; Play This Story Yourself →
              </Link>
            ) : item.character ? (
              <Link
                to={`/characters/${item.character.id}`}
                className="cosmic-glow-btn flex w-full items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold text-white"
              >
                Chat with {item.character.name} →
              </Link>
            ) : null}
            {item.story && (
              <BookAffiliateCard
                title={item.story.title}
                affiliateUrl={item.story.book_affiliate_url}
              />
            )}

            <AdSlot label="Public Reader Sponsor" />
          </div>
        </aside>
      </div>

      <ShareModal
        open={shareOpen}
        title={item.published_title}
        subtitle={
          item.published_summary ||
          (isStory
            ? `Check out this recast playthrough of ${item.story?.title} on Fablecast AI`
            : `Read this chat with ${item.character?.name} on Fablecast AI`)
        }
        url={window.location.href}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
}
