import { Bookmark, Clapperboard, Flame, Heart, MessageCircle } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useReactions } from "../context/ReactionsContext";
import type { CharacterCard as CharacterCardType } from "../types";

const CARD_GRADIENTS = [
  "from-violet-900/80 via-indigo-950 to-fuchsia-950/80",
  "from-cyan-900/70 via-slate-950 to-violet-950/80",
  "from-fuchsia-900/70 via-purple-950 to-indigo-950/80",
  "from-emerald-900/60 via-slate-950 to-indigo-950/80",
];

function fallbackAvatar(name: string) {
  return `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(name)}&backgroundColor=1e1b4b`;
}

function pickGradient(name: string) {
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
  return CARD_GRADIENTS[sum % CARD_GRADIENTS.length];
}

export function CharacterCard({ bot }: { bot: CharacterCardType }) {
  const { user } = useAuth();
  const { isLiked, isBookmarked, toggle } = useReactions();
  const navigate = useNavigate();

  const [likes, setLikes] = useState(bot.like_count || 0);
  const liked = isLiked("character", bot.id);
  const bookmarked = isBookmarked("character", bot.id);

  const handleLike = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      navigate("/auth");
      return;
    }
    const res = await toggle("character", bot.id, "like");
    if (res && typeof res.like_count === "number") {
      setLikes(res.like_count);
    }
  };

  const handleBookmark = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      navigate("/auth");
      return;
    }
    await toggle("character", bot.id, "bookmark");
  };

  return (
    <Link
      to={`/characters/${bot.id}`}
      className="cosmic-card cosmic-card-hover group flex flex-col overflow-hidden rounded-2xl"
    >
      {/* Visual Artwork Banner (inspired by mockup) */}
      <div
        className={`relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br ${pickGradient(bot.name)}`}
      >
        <img
          src={bot.avatar_url || fallbackAvatar(bot.name)}
          alt={bot.name}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#111326] via-transparent to-black/30" />

        {/* Top-left Featured / Castable pills */}
        <div className="absolute left-2.5 top-2.5 flex flex-col gap-1">
          {bot.is_featured && (
            <span className="inline-flex items-center gap-1 rounded-full border border-fuchsia-300/50 bg-gradient-to-r from-violet-600/90 to-fuchsia-600/90 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-md backdrop-blur-md">
              <Flame className="h-3 w-3 text-amber-300" />
              Featured
            </span>
          )}
          {bot.allow_story_casting && (
            <span
              title="Can be cast into interactive stories"
              className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-black/55 px-2.5 py-0.5 text-[10px] font-bold text-amber-200 backdrop-blur-md"
            >
              <Clapperboard className="h-3 w-3" />
              Castable
            </span>
          )}
        </div>

        {/* Top-right Heart & Bookmark */}
        <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleBookmark}
            title={bookmarked ? "Remove bookmark" : "Bookmark character"}
            className={`flex h-7 w-7 items-center justify-center rounded-full border backdrop-blur-md transition ${
              bookmarked
                ? "border-violet-400/60 bg-violet-600/80 text-white"
                : "border-white/15 bg-black/45 text-zinc-200 hover:border-violet-400/50 hover:text-white"
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${bookmarked ? "fill-white" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleLike}
            title={liked ? "Unlike" : "Like character"}
            className={`flex h-7 w-7 items-center justify-center rounded-full border backdrop-blur-md transition ${
              liked
                ? "border-rose-400/70 bg-rose-500/80 text-white"
                : "border-white/15 bg-black/45 text-zinc-200 hover:border-rose-400/50 hover:text-rose-200"
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${liked ? "fill-white" : ""}`} />
          </button>
        </div>

        {/* Bottom-left Chat & Like overlay pill */}
        <div className="absolute bottom-2.5 left-2.5 flex items-center gap-2 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-zinc-100 backdrop-blur-md">
          <span className="inline-flex items-center gap-1">
            <MessageCircle className="h-3 w-3 text-violet-300" />
            {bot.chat_count.toLocaleString()}
          </span>
          <span className="text-white/25">•</span>
          <span className="inline-flex items-center gap-1">
            <Heart className="h-3 w-3 text-rose-300" />
            {likes.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <h3 className="truncate text-[15px] font-extrabold text-white group-hover:text-violet-200">
            {bot.name}
          </h3>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            by @{bot.creator?.username || "creator"}
          </p>
          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-zinc-300/90">
            {bot.tagline || bot.short_description}
          </p>
        </div>

        {bot.tags.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {bot.tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-violet-400/20 bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold capitalize text-violet-200/90"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}
