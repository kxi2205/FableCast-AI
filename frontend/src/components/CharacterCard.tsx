import { Clapperboard, MessageCircle, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import type { CharacterCard as CharacterCardType } from "../types";

function fallbackAvatar(name: string) {
  return `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(name)}&backgroundColor=1e1b4b`;
}

export function CharacterCard({ bot }: { bot: CharacterCardType }) {
  return (
    <Link
      to={`/characters/${bot.id}`}
      className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#12121c] p-5 transition duration-200 hover:-translate-y-0.5 hover:border-violet-500/40 hover:bg-[#161624] hover:shadow-xl hover:shadow-violet-950/30"
    >
      <div>
        <div className="flex items-start gap-3.5">
          <img
            src={bot.avatar_url || fallbackAvatar(bot.name)}
            alt={bot.name}
            className="h-14 w-14 shrink-0 rounded-xl border border-white/10 bg-zinc-900 object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="truncate text-base font-bold text-white group-hover:text-violet-200">
                {bot.name}
              </h3>
              {bot.allow_story_casting && (
                <span
                  title="Eligible to be cast into interactive stories"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold text-amber-200"
                >
                  <Clapperboard className="h-3 w-3" />
                  Castable
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs text-zinc-400">
              by @{bot.creator?.username || "creator"}
            </p>
            {bot.tagline && (
              <p className="mt-1.5 line-clamp-2 text-xs font-medium text-violet-200/90">
                {bot.tagline}
              </p>
            )}
          </div>
        </div>

        <p className="mt-3.5 line-clamp-3 text-sm leading-relaxed text-zinc-400">
          {bot.short_description || bot.greeting}
        </p>
      </div>

      <div className="mt-4 space-y-3 border-t border-white/5 pt-3.5">
        {bot.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {bot.tags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] font-medium text-zinc-300"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between text-xs text-zinc-500">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <MessageCircle className="h-3.5 w-3.5 text-violet-400" />
              {bot.chat_count.toLocaleString()} chats
            </span>
            {bot.alternate_greetings.length > 0 && (
              <span className="inline-flex items-center gap-1 text-zinc-400">
                <Sparkles className="h-3 w-3 text-amber-300" />
                {bot.alternate_greetings.length + 1} openings
              </span>
            )}
          </div>
          <span className="font-semibold text-violet-400 group-hover:text-violet-300">
            Open →
          </span>
        </div>
      </div>
    </Link>
  );
}
