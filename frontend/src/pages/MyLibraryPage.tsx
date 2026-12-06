import { Clapperboard, Clock, Edit3, Feather, Flame, MessageSquare, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { RewardUnlockModal } from "../components/RewardUnlockModal";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { formatRelativeTime, parseUtcMs } from "../lib/timeAgo";
import type { CharacterCard, ChatSessionSummary, StoryCard } from "../types";

interface GroupedRecentChat {
  key: string;
  to: string;
  title: string;
  avatarUrl?: string;
  isStory: boolean;
  count: number;
  latest: ChatSessionSummary;
}

export function MyLibraryPage() {
  const { refreshUser } = useAuth();
  const [bots, setBots] = useState<CharacterCard[]>([]);
  const [stories, setStories] = useState<StoryCard[]>([]);
  const [chats, setChats] = useState<ChatSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [boostMsg, setBoostMsg] = useState("");
  const [rewardOpen, setRewardOpen] = useState(false);
  const [rewardReason, setRewardReason] = useState("");
  const [pendingBoost, setPendingBoost] = useState<{
    target_type: "character" | "story";
    target_id: string;
    name: string;
  } | null>(null);

  const handleBoost = async (target_type: "character" | "story", target_id: string, name: string) => {
    setBoostMsg("");
    try {
      const res = await api.boostCreation({ target_type, target_id, hours: 24 });
      await refreshUser();
      setBoostMsg(`"${name}" — ${res.message}`);
      setPendingBoost(null);
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not boost right now.";
      if (msg.includes("REWARD_OR_PLUS_REQUIRED") || msg.includes("Reward Pass")) {
        setPendingBoost({ target_type, target_id, name });
        setRewardReason(
          `Featuring "${name}" pins it to the top of Discover for 24 hours. Use Fablecast Plus or watch a quick 15s clip to earn 1 Reward Pass:`
        );
        setRewardOpen(true);
      } else {
        setBoostMsg(msg);
      }
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const [myBots, myStories, myChats] = await Promise.all([
        api.myCharacters(),
        api.myStories(),
        api.listChats(),
      ]);
      setBots(myBots);
      setStories(myStories);
      setChats(myChats);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleDeleteBot = async (id: string, name: string) => {
    if (!window.confirm(`Delete character "${name}"?`)) return;
    await api.deleteCharacter(id);
    await load();
  };

  const handleDeleteStory = async (id: string, title: string) => {
    if (!window.confirm(`Delete story "${title}"?`)) return;
    await api.deleteStory(id);
    await load();
  };

  const groupedChats = useMemo<GroupedRecentChat[]>(() => {
    const byKey = new Map<string, GroupedRecentChat>();
    const sorted = [...chats].sort(
      (a, b) =>
        Math.max(parseUtcMs(b.updated_at), parseUtcMs(b.created_at)) -
        Math.max(parseUtcMs(a.updated_at), parseUtcMs(a.created_at))
    );

    for (const chat of sorted) {
      const isStory = chat.mode === "story_playthrough" && Boolean(chat.story_id);
      const isChar = chat.mode === "character_chat" && Boolean(chat.character_id);
      const key = isChar
        ? `char:${chat.character_id}`
        : isStory
          ? `story:${chat.story_id}`
          : `session:${chat.id}`;

      const existing = byKey.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        const displayName = isStory
          ? chat.story?.title || chat.title
          : chat.character?.name || chat.title;
        byKey.set(key, {
          key,
          to: isChar
            ? `/characters/${chat.character_id}`
            : isStory
              ? `/stories/${chat.story_id}`
              : `/chat/${chat.id}`,
          title: displayName,
          avatarUrl: isChar
            ? chat.character?.avatar_url ||
              `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(displayName)}&backgroundColor=1e1b4b`
            : undefined,
          isStory,
          count: 1,
          latest: chat,
        });
      }
    }

    return Array.from(byKey.values());
  }, [chats]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-10">
      {boostMsg && (
        <div className="rounded-2xl border border-amber-400/35 bg-amber-400/10 px-4 py-3 text-xs font-semibold text-amber-200">
          {boostMsg}
        </div>
      )}
      {/* Recent Chats */}
      <section>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-white">Recent Chats</h1>
            <p className="text-sm text-zinc-400">Pick up right where your scene left off.</p>
          </div>
          <Link
            to="/"
            className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            Explore Characters
          </Link>
        </div>

        {loading ? (
          <div className="mt-4 h-28 animate-pulse rounded-2xl bg-[#12121c]" />
        ) : groupedChats.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-white/15 bg-[#11111a] p-8 text-center text-sm text-zinc-400">
            No chats yet. Pick a character from Discover to start your first scene.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {groupedChats.map((group) => (
              <Link
                key={group.key}
                to={group.to}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#12121c] p-4 transition hover:border-violet-500/40"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  {group.avatarUrl ? (
                    <img
                      src={group.avatarUrl}
                      alt={group.title}
                      className="h-11 w-11 shrink-0 rounded-xl border border-white/10 bg-zinc-900 object-cover"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                      {group.isStory ? (
                        <Clapperboard className="h-5 w-5 text-amber-300" />
                      ) : (
                        <MessageSquare className="h-5 w-5" />
                      )}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-bold text-white">{group.title}</h3>
                      {group.count > 1 && (
                        <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                          {group.count} chats
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                        <Clock className="h-3 w-3" />
                        {formatRelativeTime(group.latest.created_at)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-zinc-400">
                      {group.latest.last_message_preview || "Open character page to resume..."}
                    </p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* My Stories */}
      <section>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-extrabold text-white">My Stories</h2>
            <p className="text-sm text-zinc-400">
              Continue drafting chapters, scan for cast roles, or launch your own stories.
            </p>
          </div>
          <Link
            to="/stories/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-300"
          >
            <Feather className="h-4 w-4" />
            Write Story
          </Link>
        </div>

        {loading ? (
          <div className="mt-4 h-28 animate-pulse rounded-2xl bg-[#12121c]" />
        ) : stories.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-white/15 bg-[#11111a] p-8 text-center text-sm text-zinc-400">
            You haven&apos;t written any stories yet.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stories.map((story) => (
              <div
                key={story.id}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#12121c] p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      to={
                        story.status === "published"
                          ? `/stories/${story.id}`
                          : `/stories/edit/${story.id}`
                      }
                      className="truncate text-base font-bold text-white hover:text-amber-300"
                    >
                      {story.title}
                    </Link>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        story.status === "published"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-white/10 text-zinc-300"
                      }`}
                    >
                      {story.status}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-zinc-400">
                    {story.synopsis || "Draft manuscript"}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/5 pt-3">
                  <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                    <Clapperboard className="h-3.5 w-3.5 text-amber-300" />
                    {story.roles.length} roles • {story.chapter_count} ch
                  </span>
                  <div className="flex items-center gap-1.5">
                    {story.status === "published" && (
                      <button
                        type="button"
                        onClick={() => handleBoost("story", story.id, story.title)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 px-2 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-400/20"
                      >
                        <Flame className="h-3 w-3" />
                        {story.is_featured ? "Featured" : "Boost"}
                      </button>
                    )}
                    <Link
                      to={`/stories/edit/${story.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDeleteStory(story.id, story.title)}
                      className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* My Created Character Bots */}
      <section>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-extrabold text-white">My Character Bots</h2>
            <p className="text-sm text-zinc-400">
              Manage visibility, deep personality definitions, and story-casting permissions.
            </p>
          </div>
          <Link
            to="/studio/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
          >
            <Plus className="h-4 w-4" />
            New Character Bot
          </Link>
        </div>

        {loading ? (
          <div className="mt-4 h-28 animate-pulse rounded-2xl bg-[#12121c]" />
        ) : bots.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-white/15 bg-[#11111a] p-8 text-center text-sm text-zinc-400">
            You haven&apos;t created any character bots yet.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {bots.map((bot) => {
              const avatarSrc =
                bot.avatar_url ||
                `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(bot.name)}&backgroundColor=1e1b4b`;
              return (
              <div
                key={bot.id}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#12121c] p-5"
              >
                <div className="flex items-start gap-3.5">
                  <Link to={`/characters/${bot.id}`} className="shrink-0">
                    <img
                      src={avatarSrc}
                      alt={bot.name}
                      className="h-14 w-14 rounded-xl border border-violet-400/25 bg-zinc-900 object-cover transition hover:border-violet-400/60"
                    />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={`/characters/${bot.id}`}
                        className="truncate text-base font-bold text-white hover:text-violet-300"
                      >
                        {bot.name}
                      </Link>
                      <span className="shrink-0 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-300">
                        {bot.visibility}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-zinc-400">
                      {bot.tagline || bot.short_description}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/5 pt-3">
                  <span className="text-xs text-zinc-500">{bot.chat_count} chats</span>
                  <div className="flex items-center gap-1.5">
                    {bot.visibility === "public" && (
                      <button
                        type="button"
                        onClick={() => handleBoost("character", bot.id, bot.name)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 px-2 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-400/20"
                      >
                        <Flame className="h-3 w-3" />
                        {bot.is_featured ? "Featured" : "Boost"}
                      </button>
                    )}
                    <Link
                      to={`/studio/edit/${bot.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDeleteBot(bot.id, bot.name)}
                      className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </section>

      <RewardUnlockModal
        open={rewardOpen}
        title="Unlock 24h Featured Boost"
        reason={rewardReason}
        onClose={() => setRewardOpen(false)}
        onUnlocked={() => {
          if (pendingBoost) {
            void handleBoost(pendingBoost.target_type, pendingBoost.target_id, pendingBoost.name);
          }
        }}
      />
    </div>
  );
}
