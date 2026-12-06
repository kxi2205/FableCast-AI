import { ChevronDown, Clock, MessageSquare, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { formatRelativeTime, parseUtcMs } from "../lib/timeAgo";
import type { ChatSessionSummary } from "../types";

const MODE_LABELS: Record<string, string> = {
  split_scene: "Split Scene",
  user_led_plot: "User-Led Plot",
  classic_rp: "Classic RP",
};

interface PreviousChatsDropdownProps {
  chats: ChatSessionSummary[];
  onDelete: (sessionId: string) => Promise<void> | void;
}

export function PreviousChatsDropdown({ chats, onDelete }: PreviousChatsDropdownProps) {
  const [open, setOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Strictly order latest created chat at the top
  const sortedChats = useMemo(
    () => [...chats].sort((a, b) => parseUtcMs(b.created_at) - parseUtcMs(a.created_at)),
    [chats]
  );

  if (sortedChats.length === 0) return null;

  const latestTime = formatRelativeTime(sortedChats[0].created_at);

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDeletingId(id);
    try {
      await onDelete(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mt-6 border-t border-white/10 pt-5">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Previous Chats
        </h2>
        <span className="text-[11px] text-zinc-500">
          {sortedChats.length} {sortedChats.length === 1 ? "chat" : "chats"}
        </span>
      </div>

      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-violet-400/25 bg-[#0b0b12] px-4 py-3 text-left transition hover:border-violet-400/50"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <MessageSquare className="h-4 w-4 shrink-0 text-violet-300" />
            <span className="truncate text-sm font-semibold text-white">
              Resume a previous chat ({sortedChats.length})
            </span>
            {latestTime && (
              <span className="hidden rounded-full bg-white/5 px-2 py-0.5 text-[11px] text-zinc-400 sm:inline">
                Latest: {latestTime}
              </span>
            )}
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200 ${
              open ? "rotate-180 text-violet-300" : ""
            }`}
          />
        </button>

        {open && (
          <div className="mt-2 overflow-hidden rounded-2xl border border-violet-400/25 bg-[#0b0d1a] shadow-xl">
            {/* Fixed to show exactly 3 rows (3 × 64px + dividers = 194px); rest require scrolling */}
            <div className="max-h-[194px] divide-y divide-white/5 overflow-y-auto">
              {sortedChats.map((chat) => (
                <div
                  key={chat.id}
                  className="flex h-[64px] items-center justify-between gap-3 px-4 transition hover:bg-violet-500/10"
                >
                  <Link
                    to={`/chat/${chat.id}`}
                    className="flex min-w-0 flex-1 flex-col justify-center"
                  >
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-violet-200">
                        <Clock className="h-3 w-3 text-violet-400" />
                        {formatRelativeTime(chat.created_at)}
                      </span>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                        {MODE_LABELS[chat.narrative_mode] || chat.narrative_mode}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-zinc-400">
                      {chat.last_message_preview || "Open conversation..."}
                    </p>
                  </Link>
                  <button
                    type="button"
                    disabled={deletingId === chat.id}
                    onClick={(e) => handleDelete(e, chat.id)}
                    title="Delete this chat"
                    className="shrink-0 rounded-lg p-1.5 text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            {sortedChats.length > 3 && (
              <div className="border-t border-white/5 bg-[#090a14] px-4 py-1.5 text-center text-[10px] text-zinc-500">
                Scroll to view all {sortedChats.length} chats
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
