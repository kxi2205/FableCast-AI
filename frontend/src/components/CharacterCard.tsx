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
      className="cosmic-card cosmic-card-hover group flex h-[272px] w-full min-w-0 flex-col overflow-hidden rounded-xl sm:h-[360px] sm:rounded-2xl"
    >
      {/* Visual Artwork Banner — exact uniform height on mobile and desktop */}
      <div
        className={`relative h-[144px] w-full shrink-0 overflow-hidden bg-gradient-to-br sm:h-[200px] ${pickGradient(bot.name)}`}
      >
        <img
          src={bot.avatar_url || fallbackAvatar(bot.name)}
          alt={bot.name}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#111326] via-transparent to-black/30" />

        {/* Top-left Featured / Castable / 18+ pills */}
        <div className="absolute left-1.5 top-1.5 flex flex-col items-start gap-1 sm:left-2.5 sm:top-2.5">
          {bot.is_featured && (
            <span
              title="Featured Character"
              className="inline-flex items-center gap-0.5 rounded-full border border-fuchsia-300/50 bg-gradient-to-r from-violet-600/90 to-fuchsia-600/90 px-1.5 py-0.5 text-[9px] font-extrabold text-white shadow-md backdrop-blur-md sm:gap-1 sm:px-2.5 sm:text-[10px]"
            >
              <Flame className="h-2.5 w-2.5 text-amber-300 sm:h-3 sm:w-3" />
              Featured
            </span>
          )}
          {bot.allow_story_casting && (
            <span
              title="Can be cast into interactive stories"
              className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-black/60 p-1 text-[10px] font-bold text-amber-200 backdrop-blur-md sm:px-2.5 sm:py-0.5"
            >
              <Clapperboard className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
              <span className="hidden sm:inline">Castable</span>
            </span>
          )}
          {bot.content_rating === "mature" && (
            <span
              title="Mature / 18+ rated character"
              className="inline-flex items-center rounded-full border border-rose-400/50 bg-rose-500/80 px-1.5 py-0.5 text-[9px] font-extrabold text-white backdrop-blur-md sm:px-2 sm:text-[10px]"
            >
              18+
            </span>
          )}
        </div>

        {/* Top-right Heart & Bookmark */}
        <div className="absolute right-1.5 top-1.5 flex items-center gap-1 sm:right-2.5 sm:top-2.5 sm:gap-1.5">
          <button
            type="button"
            onClick={handleBookmark}
            title={bookmarked ? "Remove bookmark" : "Bookmark character"}
            className={`flex h-6 w-6 items-center justify-center rounded-full border backdrop-blur-md transition sm:h-7 sm:w-7 ${
              bookmarked
                ? "border-violet-400/60 bg-violet-600/80 text-white"
                : "border-white/15 bg-black/50 text-zinc-200 hover:border-violet-400/50 hover:text-white"
            }`}
          >
            <Bookmark className={`h-3 w-3 sm:h-3.5 sm:w-3.5 ${bookmarked ? "fill-white" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleLike}
            title={liked ? "Unlike" : "Like character"}
            className={`flex h-6 w-6 items-center justify-center rounded-full border backdrop-blur-md transition sm:h-7 sm:w-7 ${
              liked
                ? "border-rose-400/70 bg-rose-500/80 text-white"
                : "border-white/15 bg-black/50 text-zinc-200 hover:border-rose-400/50 hover:text-rose-200"
            }`}
          >
            <Heart className={`h-3 w-3 sm:h-3.5 sm:w-3.5 ${liked ? "fill-white" : ""}`} />
          </button>
        </div>

        {/* Bottom-left Chat & Like overlay pill */}
        <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-zinc-100 backdrop-blur-md sm:bottom-2.5 sm:left-2.5 sm:gap-2 sm:px-2.5 sm:py-1 sm:text-[11px]">
          <span className="inline-flex items-center gap-0.5 sm:gap-1">
            <MessageCircle className="h-2.5 w-2.5 text-violet-300 sm:h-3 sm:w-3" />
            {bot.chat_count.toLocaleString()}
          </span>
          <span className="text-white/25">•</span>
          <span className="inline-flex items-center gap-0.5 sm:gap-1">
            <Heart className="h-2.5 w-2.5 text-rose-300 sm:h-3 sm:w-3" />
            {likes.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Card Body */}
      <div className="flex min-h-0 flex-1 flex-col justify-between overflow-hidden p-2.5 sm:p-4">
        <div className="min-w-0 overflow-hidden">
          <h3 className="truncate text-[13px] font-extrabold text-white group-hover:text-violet-200 sm:text-[15px]">
            {bot.name}
          </h3>
          <p className="truncate text-[10px] text-zinc-400 sm:mt-0.5 sm:text-[11px]">
            @{bot.creator?.username || "creator"}
          </p>
          <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-zinc-300/90 sm:mt-2 sm:text-xs sm:leading-relaxed">
            {bot.tagline || bot.short_description}
          </p>
        </div>

        <div className="mt-1.5 flex h-[22px] shrink-0 items-center gap-1 overflow-hidden sm:mt-2.5 sm:h-[24px] sm:gap-1.5">
          {bot.tags.slice(0, 2).map((tag) => (
            <span
              key={tag}
              className="shrink-0 truncate rounded border border-violet-400/20 bg-violet-500/10 px-1.5 py-0.5 text-[9px] font-semibold capitalize text-violet-200/90 sm:rounded-md sm:px-2 sm:text-[10px]"
            >
              {tag}
            </span>
          ))}
          {bot.tags[2] && (
            <span className="hidden shrink-0 truncate rounded-md border border-violet-400/20 bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold capitalize text-violet-200/90 sm:inline">
              {bot.tags[2]}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
