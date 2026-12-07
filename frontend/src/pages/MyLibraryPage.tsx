import {
  Bookmark,
  Clapperboard,
  Clock,
  Edit3,
  ExternalLink,
  EyeOff,
  Feather,
  Flame,
  Globe,
  Heart,
  MessageSquare,
  Plus,
  ScrollText,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { RewardUnlockModal } from "../components/RewardUnlockModal";
import { useAuth } from "../context/AuthContext";
import { useReactions } from "../context/ReactionsContext";
import { api } from "../lib/api";
import { formatRelativeTime, parseUtcMs } from "../lib/timeAgo";
import type {
  CharacterCard,
  ChatSessionSummary,
  PublishedPlaythroughCard,
  StoryCard,
} from "../types";

type LibraryTab = "chats" | "published" | "saved" | "stories" | "bots";
type SavedFilter = "all" | "bookmarked" | "liked";

interface GroupedRecentChat {
  key: string;
  to: string;
  title: string;
  avatarUrl?: string;
  isStory: boolean;
  count: number;
  latest: ChatSessionSummary;
}

const VALID_TABS: LibraryTab[] = ["chats", "published", "saved", "stories", "bots"];

export function MyLibraryPage() {
  const { refreshUser } = useAuth();
  const { reactions, isLiked, isBookmarked } = useReactions();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = VALID_TABS.includes(searchParams.get("tab") as LibraryTab)
    ? (searchParams.get("tab") as LibraryTab)
    : "chats";
  const [activeTab, setActiveTab] = useState<LibraryTab>(initialTab);
  const [savedFilter, setSavedFilter] = useState<SavedFilter>("all");

  const [bots, setBots] = useState<CharacterCard[]>([]);
  const [stories, setStories] = useState<StoryCard[]>([]);
  const [chats, setChats] = useState<ChatSessionSummary[]>([]);

  // Catalog lists used to hydrate Favorites & Bookmarks cards
  const [allCharacters, setAllCharacters] = useState<CharacterCard[]>([]);
  const [allStories, setAllStories] = useState<StoryCard[]>([]);
  const [allPlaythroughs, setAllPlaythroughs] = useState<PublishedPlaythroughCard[]>([]);

  const [loading, setLoading] = useState(true);
  const [boostNotice, setBoostNotice] = useState<{
    text: string;
    to?: string;
    linkLabel?: string;
  } | null>(null);
  const [unpublishingId, setUnpublishingId] = useState<string | null>(null);
  const [rewardOpen, setRewardOpen] = useState(false);
  const [rewardReason, setRewardReason] = useState("");
  const [pendingBoost, setPendingBoost] = useState<{
    target_type: "character" | "story";
    target_id: string;
    name: string;
  } | null>(null);

  const selectTab = (next: LibraryTab) => {
    setActiveTab(next);
    if (next === "chats") {
      setSearchParams({});
    } else {
      setSearchParams({ tab: next });
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const [myBots, myStories, myChats, pubChars, pubStories, pubReads] = await Promise.all([
        api.myCharacters(),
        api.myStories(),
        api.listChats(),
        api.discoverCharacters().catch(() => []),
        api.discoverStories().catch(() => []),
        api.listPlaythroughs().catch(() => []),
      ]);
      setBots(myBots);
      setStories(myStories);
      setChats(myChats);
      setAllCharacters(pubChars);
      setAllStories(pubStories);
      setAllPlaythroughs(pubReads);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleBoost = async (target_type: "character" | "story", target_id: string, name: string) => {
    setBoostNotice(null);
    try {
      const res = await api.boostCreation({ target_type, target_id, hours: 24 });
      await refreshUser();
      setBoostNotice({
        text: `"${name}" — ${res.message}`,
        to: target_type === "story" ? "/stories" : "/",
        linkLabel: target_type === "story" ? "View on Stories →" : "View on Discover →",
      });
      setPendingBoost(null);
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not boost right now.";
      if (msg.includes("REWARD_OR_PLUS_REQUIRED") || msg.includes("Reward Pass")) {
        setPendingBoost({ target_type, target_id, name });
        setRewardReason(
          `Featuring "${name}" pins it to the top of ${
            target_type === "story" ? "Stories" : "Discover"
          } for 24 hours. Use Fablecast Plus or watch a quick 15s clip to earn 1 Reward Pass:`
        );
        setRewardOpen(true);
      } else {
        setBoostNotice({ text: msg });
      }
    }
  };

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

  const handleUnpublishChat = async (sessionId: string) => {
    setUnpublishingId(sessionId);
    try {
      await api.unpublishPlaythrough(sessionId);
      await load();
    } finally {
      setUnpublishingId(null);
    }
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

  const publishedChats = useMemo(
    () =>
      chats
        .filter((c) => c.is_published)
        .sort(
          (a, b) =>
            Math.max(parseUtcMs(b.updated_at), parseUtcMs(b.created_at)) -
            Math.max(parseUtcMs(a.updated_at), parseUtcMs(a.created_at))
        ),
    [chats]
  );

  // Merge own bots/stories with public catalogs so even private/unlisted saved items appear
  const savedCharacters = useMemo(() => {
    const merged = new Map<string, CharacterCard>();
    for (const b of [...allCharacters, ...bots]) merged.set(b.id, b);
    const ids =
      savedFilter === "bookmarked"
        ? new Set(reactions.bookmarked_characters)
        : savedFilter === "liked"
          ? new Set(reactions.liked_characters)
          : new Set([...reactions.bookmarked_characters, ...reactions.liked_characters]);
    return Array.from(merged.values()).filter((b) => ids.has(b.id));
  }, [allCharacters, bots, reactions, savedFilter]);

  const savedStories = useMemo(() => {
    const merged = new Map<string, StoryCard>();
    for (const s of [...allStories, ...stories]) merged.set(s.id, s);
    const ids =
      savedFilter === "bookmarked"
        ? new Set(reactions.bookmarked_stories)
        : savedFilter === "liked"
          ? new Set(reactions.liked_stories)
          : new Set([...reactions.bookmarked_stories, ...reactions.liked_stories]);
    return Array.from(merged.values()).filter((s) => ids.has(s.id));
  }, [allStories, stories, reactions, savedFilter]);

  const savedPlaythroughs = useMemo(() => {
    const ids =
      savedFilter === "bookmarked"
        ? new Set(reactions.bookmarked_playthroughs)
        : savedFilter === "liked"
          ? new Set(reactions.liked_playthroughs)
          : new Set([...reactions.bookmarked_playthroughs, ...reactions.liked_playthroughs]);
    return allPlaythroughs.filter((p) => ids.has(p.id));
  }, [allPlaythroughs, reactions, savedFilter]);

  const totalSavedAll = useMemo(() => {
    const cIds = new Set([...reactions.bookmarked_characters, ...reactions.liked_characters]);
    const sIds = new Set([...reactions.bookmarked_stories, ...reactions.liked_stories]);
    const pIds = new Set([...reactions.bookmarked_playthroughs, ...reactions.liked_playthroughs]);
    return cIds.size + sIds.size + pIds.size;
  }, [reactions]);

  const tabs: { id: LibraryTab; label: string; shortLabel: string; count: number }[] = [
    { id: "chats", label: "Recent Chats", shortLabel: "Chats", count: groupedChats.length },
    { id: "published", label: "Published Chats", shortLabel: "Published", count: publishedChats.length },
    { id: "saved", label: "Favorites & Bookmarks", shortLabel: "Saved", count: totalSavedAll },
    { id: "stories", label: "My Stories", shortLabel: "Stories", count: stories.length },
    { id: "bots", label: "My Bots", shortLabel: "Bots", count: bots.length },
  ];

  return (
    <div className="mx-auto w-full max-w-[1600px] px-3 py-3 sm:px-7 sm:py-7">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 sm:items-end sm:gap-4">
        <div>
          <h1 className="text-lg font-extrabold text-white sm:text-3xl">My Library</h1>
          <p className="mt-1 hidden text-sm text-zinc-400 sm:block">
            Your chats, published reads, saved favorites, stories, and created character bots.
          </p>
        </div>

        <div className="hidden shrink-0 items-center gap-2 sm:flex">
          <Link
            to="/stories/new"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3.5 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-400/20"
          >
            <Feather className="h-3.5 w-3.5" />
            <span>Write Story</span>
          </Link>
          <Link
            to="/studio/new"
            className="cosmic-glow-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Character Bot</span>
          </Link>
        </div>
      </div>

      {/* Library Tabs */}
      <div className="no-scrollbar mt-3.5 flex items-center gap-4 overflow-x-auto overflow-y-hidden border-b border-violet-500/15 sm:mt-6 sm:gap-5">
        {tabs.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => selectTab(t.id)}
              className={`relative flex shrink-0 items-center gap-1.5 pb-2.5 text-xs font-bold transition sm:gap-2 sm:pb-3 sm:text-sm ${
                active ? "text-white" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <span className="sm:hidden">{t.shortLabel}</span>
              <span className="hidden sm:inline">{t.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold sm:px-2 ${
                  active ? "bg-violet-500/30 text-violet-100" : "bg-white/5 text-zinc-400"
                }`}
              >
                {t.count}
              </span>
              {active && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400" />
              )}
            </button>
          );
        })}
      </div>

      {boostNotice && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-amber-400/10 px-4 py-3 text-xs font-semibold text-amber-200">
          <span>{boostNotice.text}</span>
          {boostNotice.to && boostNotice.linkLabel && (
            <Link
              to={boostNotice.to}
              className="shrink-0 rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-bold text-zinc-950 hover:bg-amber-300"
            >
              {boostNotice.linkLabel}
            </Link>
          )}
        </div>
      )}

      {/* TAB 1: Recent Chats */}
      {activeTab === "chats" && (
        <section className="mt-4 sm:mt-6">
          {loading ? (
            <div className="h-28 animate-pulse rounded-2xl bg-[#12121c]" />
          ) : groupedChats.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#11111a] p-8 text-center sm:p-10">
              <p className="text-sm text-zinc-400">
                No chats yet. Pick a character from Discover to start your first scene.
              </p>
              <Link
                to="/"
                className="cosmic-glow-btn mt-4 inline-flex rounded-xl px-4 py-2 text-xs font-bold text-white"
              >
                Explore Characters
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:gap-3 md:grid-cols-2">
              {groupedChats.map((group) => (
                <Link
                  key={group.key}
                  to={group.to}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-[#12121c] p-3 transition hover:border-violet-500/40 sm:gap-3 sm:rounded-2xl sm:p-4"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3.5">
                    {group.avatarUrl ? (
                      <img
                        src={group.avatarUrl}
                        alt={group.title}
                        className="h-9 w-9 shrink-0 rounded-xl border border-white/10 bg-zinc-900 object-cover sm:h-11 sm:w-11"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 sm:h-11 sm:w-11">
                        {group.isStory ? (
                          <Clapperboard className="h-4 w-4 text-amber-300 sm:h-5 sm:w-5" />
                        ) : (
                          <MessageSquare className="h-4 w-4 sm:h-5 sm:w-5" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <h3 className="truncate text-xs font-bold text-white sm:text-sm">
                          {group.title}
                        </h3>
                        {group.count > 1 && (
                          <span className="rounded-full bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-violet-200 sm:px-2 sm:text-[10px]">
                            {group.count}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500 sm:text-[11px]">
                          <Clock className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                          {formatRelativeTime(group.latest.created_at)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-zinc-400 sm:text-xs">
                        {group.latest.last_message_preview || "Open character page to resume..."}
                      </p>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: My Published Chats & Story Runs */}
      {activeTab === "published" && (
        <section className="mt-4 sm:mt-6">
          {loading ? (
            <div className="h-28 animate-pulse rounded-2xl bg-[#12121c]" />
          ) : publishedChats.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#11111a] p-8 text-center sm:p-10">
              <Globe className="mx-auto h-7 w-7 text-violet-300" />
              <p className="mt-2.5 text-sm font-bold text-white">No published chats yet</p>
              <p className="mt-1 text-xs text-zinc-400">
                Open any character chat or story playthrough and click{" "}
                <strong className="text-violet-200">Publish</strong> in the top header to share it
                with the community.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
              {publishedChats.map((chat) => {
                const isStory = chat.mode === "story_playthrough";
                const subjectName = isStory
                  ? chat.story?.title || "Story Playthrough"
                  : chat.character?.name || "Character Chat";
                const avatarSrc = !isStory
                  ? chat.character?.avatar_url ||
                    `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(subjectName)}&backgroundColor=1e1b4b`
                  : undefined;

                return (
                  <div
                    key={chat.id}
                    className="flex h-[172px] w-full min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-violet-400/20 bg-[#12121c] p-3 sm:h-[208px] sm:rounded-2xl sm:p-5"
                  >
                    <div className="min-h-0 flex-1 overflow-hidden">
                      <div className="flex items-center justify-between gap-2 sm:items-start sm:gap-3.5">
                        {avatarSrc ? (
                          <img
                            src={avatarSrc}
                            alt={subjectName}
                            className="h-9 w-9 shrink-0 rounded-xl border border-white/10 bg-zinc-900 object-cover sm:h-12 sm:w-12"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300 sm:h-12 sm:w-12">
                            <Clapperboard className="h-4 w-4 sm:h-5 sm:w-5" />
                          </div>
                        )}
                        <div className="flex min-w-0 flex-1 items-center justify-end gap-1 sm:hidden">
                          <span className="truncate rounded-full bg-white/5 px-2 py-0.5 text-[9px] font-semibold text-zinc-300">
                            {isStory ? "Story" : "Chat"}
                          </span>
                        </div>
                        <div className="hidden min-w-0 flex-1 sm:block">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                              Published
                            </span>
                            <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                              {isStory ? "Recast Story" : "1-on-1 Chat"}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                              <Clock className="h-3 w-3" />
                              {formatRelativeTime(chat.updated_at || chat.created_at)}
                            </span>
                          </div>
                          <Link
                            to={`/playthroughs/${chat.id}`}
                            className="mt-1.5 block truncate text-base font-bold text-white hover:text-violet-300"
                          >
                            {chat.published_title || chat.title}
                          </Link>
                          <p className="mt-0.5 truncate text-xs text-violet-200/80">
                            {subjectName}
                          </p>
                          {chat.published_summary && (
                            <p className="mt-1 line-clamp-1 text-xs text-zinc-400">
                              {chat.published_summary}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Mobile Title + Meta */}
                      <div className="mt-2 sm:hidden">
                        <Link
                          to={`/playthroughs/${chat.id}`}
                          className="block truncate text-xs font-bold text-white hover:text-violet-300"
                        >
                          {chat.published_title || chat.title}
                        </Link>
                        <p className="mt-0.5 truncate text-[10px] text-zinc-400">
                          {formatRelativeTime(chat.updated_at || chat.created_at)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2 flex shrink-0 items-center justify-between gap-1 border-t border-white/5 pt-2 sm:mt-3 sm:gap-2 sm:pt-3">
                      <div className="flex items-center gap-1 sm:gap-2">
                        <Link
                          to={`/playthroughs/${chat.id}`}
                          title="View Live"
                          className="inline-flex items-center gap-1 rounded-lg bg-violet-600/25 p-1.5 text-xs font-semibold text-violet-100 hover:bg-violet-600/40 sm:px-3 sm:py-1.5"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">View Live</span>
                        </Link>
                        <Link
                          to={`/chat/${chat.id}`}
                          title="Open Chat"
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 p-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 sm:px-3 sm:py-1.5"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Open Chat</span>
                        </Link>
                      </div>
                      <button
                        type="button"
                        disabled={unpublishingId === chat.id}
                        onClick={() => handleUnpublishChat(chat.id)}
                        title="Make Private"
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 p-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-50 sm:px-2.5 sm:py-1.5"
                      >
                        <EyeOff className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">
                          {unpublishingId === chat.id ? "Updating..." : "Make Private"}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Favorites & Bookmarks */}
      {activeTab === "saved" && (
        <section className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 rounded-xl border border-violet-400/20 bg-[#0c0e1e] p-1 text-xs">
              {(
                [
                  { id: "all", label: "All Saved" },
                  { id: "bookmarked", label: "Bookmarked" },
                  { id: "liked", label: "Liked" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSavedFilter(f.id)}
                  className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                    savedFilter === f.id
                      ? "bg-violet-600 text-white"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="h-28 animate-pulse rounded-2xl bg-[#12121c]" />
          ) : savedCharacters.length === 0 &&
            savedStories.length === 0 &&
            savedPlaythroughs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#11111a] p-10 text-center">
              <Bookmark className="mx-auto h-7 w-7 text-violet-300" />
              <p className="mt-2.5 text-sm font-bold text-white">Nothing saved here yet</p>
              <p className="mt-1 text-xs text-zinc-400">
                Tap the heart or bookmark icon on any Character Bot, Story, or Published Read to
                keep it right here.
              </p>
              <Link
                to="/"
                className="cosmic-glow-btn mt-4 inline-flex rounded-xl px-4 py-2 text-xs font-bold text-white"
              >
                Explore Discover
              </Link>
            </div>
          ) : (
            <>
              {savedCharacters.length > 0 && (
                <div>
                  <h2 className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400 sm:mb-3 sm:text-xs">
                    Character Bots ({savedCharacters.length})
                  </h2>
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
                    {savedCharacters.map((bot) => {
                      const avatarSrc =
                        bot.avatar_url ||
                        `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(bot.name)}&backgroundColor=1e1b4b`;
                      return (
                        <Link
                          key={bot.id}
                          to={`/characters/${bot.id}`}
                          className="flex h-[126px] w-full min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-xl border border-white/10 bg-[#12121c] p-2.5 transition hover:border-violet-500/40 sm:h-[88px] sm:flex-row sm:items-center sm:gap-3.5 sm:rounded-2xl sm:p-4"
                        >
                          <div className="flex items-center justify-between gap-2 sm:block">
                            <img
                              src={avatarSrc}
                              alt={bot.name}
                              className="h-10 w-10 shrink-0 rounded-xl border border-white/10 bg-zinc-900 object-cover sm:h-12 sm:w-12"
                            />
                            <div className="flex shrink-0 items-center gap-1 sm:hidden">
                              {isLiked("character", bot.id) && (
                                <Heart className="h-3 w-3 fill-rose-400 text-rose-400" />
                              )}
                              {isBookmarked("character", bot.id) && (
                                <Bookmark className="h-3 w-3 fill-violet-300 text-violet-300" />
                              )}
                            </div>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="truncate text-xs font-bold text-white sm:text-sm">
                                {bot.name}
                              </h3>
                              <div className="hidden shrink-0 items-center gap-1 sm:flex">
                                {isLiked("character", bot.id) && (
                                  <Heart className="h-3.5 w-3.5 fill-rose-400 text-rose-400" />
                                )}
                                {isBookmarked("character", bot.id) && (
                                  <Bookmark className="h-3.5 w-3.5 fill-violet-300 text-violet-300" />
                                )}
                              </div>
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-400 sm:line-clamp-1 sm:text-xs">
                              {bot.tagline || bot.short_description}
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              {savedStories.length > 0 && (
                <div>
                  <h2 className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400 sm:mb-3 sm:text-xs">
                    Stories ({savedStories.length})
                  </h2>
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
                    {savedStories.map((story) => (
                      <Link
                        key={story.id}
                        to={`/stories/${story.id}`}
                        className="flex h-[116px] w-full min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-xl border border-white/10 bg-[#12121c] p-2.5 transition hover:border-amber-400/40 sm:h-[104px] sm:flex-row sm:items-start sm:gap-3 sm:rounded-2xl sm:p-4"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 sm:gap-2">
                            <Clapperboard className="h-3.5 w-3.5 shrink-0 text-amber-300 sm:h-4 sm:w-4" />
                            <h3 className="truncate text-xs font-bold text-white sm:text-sm">
                              {story.title}
                            </h3>
                          </div>
                          <p className="mt-1 line-clamp-2 text-[11px] text-zinc-400 sm:text-xs">
                            {story.synopsis}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {isLiked("story", story.id) && (
                            <Heart className="h-3 w-3 fill-rose-400 text-rose-400 sm:h-3.5 sm:w-3.5" />
                          )}
                          {isBookmarked("story", story.id) && (
                            <Bookmark className="h-3 w-3 fill-violet-300 text-violet-300 sm:h-3.5 sm:w-3.5" />
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {savedPlaythroughs.length > 0 && (
                <div>
                  <h2 className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400 sm:mb-3 sm:text-xs">
                    Published Reads ({savedPlaythroughs.length})
                  </h2>
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
                    {savedPlaythroughs.map((read) => (
                      <Link
                        key={read.id}
                        to={`/playthroughs/${read.id}`}
                        className="flex h-[116px] w-full min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-xl border border-white/10 bg-[#12121c] p-2.5 transition hover:border-fuchsia-400/40 sm:h-[104px] sm:flex-row sm:items-start sm:gap-3 sm:rounded-2xl sm:p-4"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 sm:gap-2">
                            <ScrollText className="h-3.5 w-3.5 shrink-0 text-fuchsia-300 sm:h-4 sm:w-4" />
                            <h3 className="truncate text-xs font-bold text-white sm:text-sm">
                              {read.published_title}
                            </h3>
                          </div>
                          <p className="mt-1 line-clamp-2 text-[11px] text-zinc-400 sm:text-xs">
                            {read.published_summary || read.story?.title || read.character?.name}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {isLiked("playthrough", read.id) && (
                            <Heart className="h-3 w-3 fill-rose-400 text-rose-400 sm:h-3.5 sm:w-3.5" />
                          )}
                          {isBookmarked("playthrough", read.id) && (
                            <Bookmark className="h-3 w-3 fill-violet-300 text-violet-300 sm:h-3.5 sm:w-3.5" />
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* TAB 4: My Stories */}
      {activeTab === "stories" && (
        <section className="mt-4 sm:mt-6">
          {loading ? (
            <div className="h-28 animate-pulse rounded-2xl bg-[#12121c]" />
          ) : stories.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#11111a] p-8 text-center text-sm text-zinc-400 sm:p-10">
              You haven&apos;t written any stories yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
              {stories.map((story) => (
                <div
                  key={story.id}
                  className="flex h-[164px] w-full min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-white/10 bg-[#12121c] p-3 sm:h-[188px] sm:rounded-2xl sm:p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                      <Link
                        to={
                          story.status === "published"
                            ? `/stories/${story.id}`
                            : `/stories/edit/${story.id}`
                        }
                        className="line-clamp-2 text-xs font-bold leading-snug text-white hover:text-amber-300 sm:truncate sm:text-base"
                      >
                        {story.title}
                      </Link>
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase sm:px-2 sm:text-[10px] ${
                          story.status === "published"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-white/10 text-zinc-300"
                        }`}
                      >
                        {story.status === "published" ? "Live" : story.status}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-zinc-400 sm:text-xs">
                      {story.synopsis || "Draft manuscript"}
                    </p>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-white/5 pt-2.5 sm:mt-4 sm:pt-3">
                    <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500 sm:text-xs">
                      <Clapperboard className="h-3 w-3 text-amber-300 sm:h-3.5 sm:w-3.5" />
                      {story.roles.length}r • {story.chapter_count}ch
                    </span>
                    <div className="flex items-center gap-1 sm:gap-1.5">
                      {story.status === "published" && (
                        <button
                          type="button"
                          onClick={() => handleBoost("story", story.id, story.title)}
                          title={story.is_featured ? "Featured" : "Boost"}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 p-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-400/20 sm:px-2 sm:py-1.5"
                        >
                          <Flame className="h-3 w-3" />
                          <span className="hidden sm:inline">
                            {story.is_featured ? "Featured" : "Boost"}
                          </span>
                        </button>
                      )}
                      <Link
                        to={`/stories/edit/${story.id}`}
                        title="Edit Story"
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 p-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 sm:px-2.5 sm:py-1.5"
                      >
                        <Edit3 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        <span className="hidden sm:inline">Edit</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDeleteStory(story.id, story.title)}
                        title="Delete Story"
                        className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 5: My Created Character Bots */}
      {activeTab === "bots" && (
        <section className="mt-4 sm:mt-6">
          {loading ? (
            <div className="h-28 animate-pulse rounded-2xl bg-[#12121c]" />
          ) : bots.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#11111a] p-8 text-center text-sm text-zinc-400 sm:p-10">
              You haven&apos;t created any character bots yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
              {bots.map((bot) => {
                const avatarSrc =
                  bot.avatar_url ||
                  `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(bot.name)}&backgroundColor=1e1b4b`;
                return (
                  <div
                    key={bot.id}
                    className="flex h-[178px] w-full min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-white/10 bg-[#12121c] p-3 sm:h-[188px] sm:rounded-2xl sm:p-5"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3.5">
                      <div className="flex items-start justify-between gap-2 sm:block">
                        <Link to={`/characters/${bot.id}`} className="shrink-0">
                          <img
                            src={avatarSrc}
                            alt={bot.name}
                            className="h-11 w-11 rounded-xl border border-violet-400/25 bg-zinc-900 object-cover transition hover:border-violet-400/60 sm:h-14 sm:w-14"
                          />
                        </Link>
                        <span className="shrink-0 rounded-full border border-white/10 bg-white/5 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-zinc-300 sm:hidden">
                          {bot.visibility}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            to={`/characters/${bot.id}`}
                            className="truncate text-xs font-bold text-white hover:text-violet-300 sm:text-base"
                          >
                            {bot.name}
                          </Link>
                          <span className="hidden shrink-0 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-300 sm:inline-flex">
                            {bot.visibility}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-400 sm:mt-1 sm:text-xs">
                          {bot.tagline || bot.short_description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-white/5 pt-2.5 sm:mt-4 sm:pt-3">
                      <span className="text-[10px] text-zinc-500 sm:text-xs">
                        {bot.chat_count} chats
                      </span>
                      <div className="flex items-center gap-1 sm:gap-1.5">
                        {bot.visibility === "public" && (
                          <button
                            type="button"
                            onClick={() => handleBoost("character", bot.id, bot.name)}
                            title={bot.is_featured ? "Featured" : "Boost"}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 p-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-400/20 sm:px-2 sm:py-1.5"
                          >
                            <Flame className="h-3 w-3" />
                            <span className="hidden sm:inline">
                              {bot.is_featured ? "Featured" : "Boost"}
                            </span>
                          </button>
                        )}
                        <Link
                          to={`/studio/edit/${bot.id}`}
                          title="Edit Bot"
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 p-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 sm:px-2.5 sm:py-1.5"
                        >
                          <Edit3 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                          <span className="hidden sm:inline">Edit</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDeleteBot(bot.id, bot.name)}
                          title="Delete Bot"
                          className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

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
