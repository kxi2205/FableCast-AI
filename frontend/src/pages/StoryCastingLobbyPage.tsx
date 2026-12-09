import {
  BookOpen,
  ChevronDown,
  Clapperboard,
  Edit3,
  Play,
  RotateCcw,
  Search,
  Share2,
  UserCheck,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AdSlot } from "../components/AdSlot";
import { BookAffiliateCard } from "../components/BookAffiliateCard";
import { CosmicSelect } from "../components/CosmicSelect";
import { PreviousChatsDropdown } from "../components/PreviousChatsDropdown";
import { RewardUnlockModal } from "../components/RewardUnlockModal";
import { ShareModal } from "../components/ShareModal";
import { useAuth } from "../context/AuthContext";
import { useReactions } from "../context/ReactionsContext";
import { api } from "../lib/api";
import type {
  CharacterCard,
  ChatSessionSummary,
  NarrativeMode,
  StoryDetail,
  StoryRole,
  UserPersona,
} from "../types";

const NARRATIVE_MODES: { id: NarrativeMode; label: string; desc: string }[] = [
  {
    id: "split_scene",
    label: "Split Scene",
    desc: "Each character speaks in their own bubble, followed by clean Plot & Action continuation cards.",
  },
  {
    id: "user_led_plot",
    label: "User-Led Plot",
    desc: "You steer the plot & stage directions; cast characters strictly react in-character.",
  },
  {
    id: "classic_rp",
    label: "Classic RP",
    desc: "Single combined narrative bubble blending *actions* and dialogue.",
  },
];

const CAST_TAG_FILTERS = [
  "fantasy",
  "sci-fi",
  "mystery",
  "romance",
  "male-lead",
  "female-lead",
  "anti-hero",
  "anime",
  "slow-burn",
  "adventure",
];

function avatarFor(name: string, url?: string) {
  return (
    url ||
    `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(name)}&backgroundColor=1e1b4b`
  );
}

export function StoryCastingLobbyPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { reactions } = useReactions();
  const navigate = useNavigate();

  const [story, setStory] = useState<StoryDetail | null>(null);
  const [myCastableBots, setMyCastableBots] = useState<CharacterCard[]>([]);
  const [popularBots, setPopularBots] = useState<CharacterCard[]>([]);
  const [botCache, setBotCache] = useState<Record<string, CharacterCard>>({});
  const [personas, setPersonas] = useState<UserPersona[]>([]);
  const [previousChats, setPreviousChats] = useState<ChatSessionSummary[]>([]);

  // Casting state: roleId -> botId | null
  const [assignments, setAssignments] = useState<Record<string, string | null>>({});
  const [userRoleId, setUserRoleId] = useState<string | null>(null);
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>("");
  const [narrativeMode, setNarrativeMode] = useState<NarrativeMode>("split_scene");

  // Bot picker modal (tabs + live backend search + multi-tag filter)
  const [pickingRole, setPickingRole] = useState<StoryRole | null>(null);
  const [pickerTab, setPickerTab] = useState<"popular" | "mine" | "favorites">("popular");
  const [botSearch, setBotSearch] = useState("");
  const [selectedBotTags, setSelectedBotTags] = useState<string[]>([]);
  const [searchingBots, setSearchingBots] = useState(false);

  // Manuscript reader toggle & role board filter/windowing (scales cleanly to 20+ roles)
  const [previewChapterIdx, setPreviewChapterIdx] = useState<number | null>(null);
  const [roleSearch, setRoleSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "recast">("all");
  const [showAllRoles, setShowAllRoles] = useState(false);

  const [loading, setLoading] = useState(true);
  const [launching, setLaunching] = useState(false);
  const [rewardOpen, setRewardOpen] = useState(false);
  const [rewardReason, setRewardReason] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      api.getStory(id),
      api.discoverCharacters({ castable_only: true, limit: 24 }),
      user ? api.myCharacters() : Promise.resolve([]),
    ])
      .then(([s, pubBots, myBots]) => {
        setStory(s);
        const ownCastable = myBots.filter((b) => b.allow_story_casting);
        setMyCastableBots(ownCastable);
        setPopularBots(pubBots);
        const nextCache: Record<string, CharacterCard> = {};
        for (const b of [...ownCastable, ...pubBots]) {
          nextCache[b.id] = b;
        }
        setBotCache(nextCache);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load story."))
      .finally(() => setLoading(false));
  }, [id, user]);

  // Live debounced backend search when modal is open on Popular tab
  useEffect(() => {
    if (!pickingRole || pickerTab !== "popular") return;
    let active = true;
    setSearchingBots(true);
    const timer = setTimeout(() => {
      api
        .discoverCharacters({
          q: botSearch.trim() || undefined,
          tags: selectedBotTags.length > 0 ? selectedBotTags : undefined,
          castable_only: true,
          limit: 24,
        })
        .then((res) => {
          if (!active) return;
          setPopularBots(res);
          setBotCache((prev) => {
            const next = { ...prev };
            for (const b of res) next[b.id] = b;
            return next;
          });
        })
        .catch(() => {})
        .finally(() => {
          if (active) setSearchingBots(false);
        });
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [pickingRole, pickerTab, botSearch, selectedBotTags]);

  useEffect(() => {
    if (!user) return;
    if (user.default_narrative_mode) {
      setNarrativeMode(user.default_narrative_mode);
    }
    api
      .listPersonas()
      .then((list) => {
        setPersonas(list);
        const def = list.find((p) => p.is_default);
        if (def) setSelectedPersonaId(def.id);
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user || !id) {
      setPreviousChats([]);
      return;
    }
    api
      .listChats({ story_id: id })
      .then(setPreviousChats)
      .catch(() => {});
  }, [user, id]);

  const handleDeletePreviousChat = async (sessionId: string) => {
    await api.deleteChat(sessionId);
    setPreviousChats((prev) => prev.filter((c) => c.id !== sessionId));
  };

  const botsById = new Map(Object.entries(botCache));

  const toggleBotTag = (tag: string) => {
    setSelectedBotTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const assignBotToRole = (roleId: string, botId: string | null) => {
    setAssignments((prev) => ({ ...prev, [roleId]: botId }));
    if (botId && userRoleId === roleId) {
      setUserRoleId(null);
    }
    setPickingRole(null);
  };

  const toggleUserRole = (roleId: string) => {
    if (userRoleId === roleId) {
      setUserRoleId(null);
    } else {
      setUserRoleId(roleId);
      setAssignments((prev) => ({ ...prev, [roleId]: null }));
    }
  };

  const handleLaunchStory = async () => {
    if (!story) return;
    if (!user) {
      navigate("/auth");
      return;
    }
    setLaunching(true);
    setError("");
    try {
      const session = await api.createStoryPlaythrough({
        story_id: story.id,
        cast_assignments: assignments,
        user_role_id: userRoleId,
        user_persona_id: selectedPersonaId || null,
        narrative_mode: narrativeMode,
      });
      navigate(`/chat/${session.id}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to start story playthrough.";
      if (msg.includes("REWARD_OR_PLUS_REQUIRED:")) {
        setRewardReason(msg.split("REWARD_OR_PLUS_REQUIRED:")[1] || "");
        setRewardOpen(true);
      } else {
        setError(msg);
      }
    } finally {
      setLaunching(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1600px] px-4 py-12 sm:px-7">
        <div className="h-96 animate-pulse rounded-3xl bg-[#12121c]" />
      </div>
    );
  }

  if (!story) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-lg font-bold text-white">{error || "Story not found"}</p>
        <Link to="/stories" className="mt-3 inline-block text-sm text-violet-400 hover:underline">
          ← Back to Stories
        </Link>
      </div>
    );
  }

  const favIds = new Set([...reactions.liked_characters, ...reactions.bookmarked_characters]);
  const favoriteCastableBots = Object.values(botCache).filter(
    (b) => b.allow_story_casting && favIds.has(b.id)
  );

  const filterLocally = (list: CharacterCard[]) => {
    const q = botSearch.trim().toLowerCase();
    return list.filter((b) => {
      if (selectedBotTags.length > 0) {
        const lowerTags = (b.tags || []).map((t) => t.toLowerCase());
        if (!selectedBotTags.every((req) => lowerTags.includes(req))) return false;
      }
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.tagline.toLowerCase().includes(q) ||
        b.short_description.toLowerCase().includes(q) ||
        (b.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  };

  const filteredBots =
    pickerTab === "popular"
      ? popularBots
      : pickerTab === "mine"
        ? filterLocally(myCastableBots)
        : filterLocally(favoriteCastableBots);

  const recastCount =
    Object.values(assignments).filter(Boolean).length + (userRoleId ? 1 : 0);

  const roleSearchClean = roleSearch.trim().toLowerCase();
  const filteredRoles = story.roles.filter((r) => {
    const isChanged = Boolean(assignments[r.id]) || userRoleId === r.id;
    if (roleFilter === "recast" && !isChanged) return false;
    if (!roleSearchClean) return true;
    const assigned = assignments[r.id] ? botsById.get(assignments[r.id]!) : null;
    return (
      r.role_name.toLowerCase().includes(roleSearchClean) ||
      r.character_name.toLowerCase().includes(roleSearchClean) ||
      (r.role_description || "").toLowerCase().includes(roleSearchClean) ||
      (assigned?.name || "").toLowerCase().includes(roleSearchClean)
    );
  });

  const INITIAL_VISIBLE_ROLES = 4;
  const isFilteringRoles = Boolean(roleSearchClean) || roleFilter === "recast";
  const visibleRoles =
    showAllRoles || isFilteringRoles
      ? filteredRoles
      : filteredRoles.slice(0, INITIAL_VISIBLE_ROLES);
  const hiddenRolesCount = Math.max(0, filteredRoles.length - visibleRoles.length);

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-4 px-3 py-3 sm:space-y-6 sm:px-7 sm:py-7">
      {/* Story Overview Header */}
      <div className="rounded-2xl border border-white/10 bg-[#12121c] p-4 sm:rounded-3xl sm:p-8">
        <div className="flex items-start justify-between gap-2.5 sm:gap-4">
          <div className="min-w-0 max-w-4xl flex-1">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-semibold capitalize text-violet-200 sm:px-3 sm:text-xs">
                {story.genre}
              </span>
              <span className="text-[11px] text-zinc-400 sm:text-xs">
                @{story.author?.username || "author"} • {story.chapters.length} ch •{" "}
                {story.play_count} plays
              </span>
            </div>
            <h1 className="mt-2 text-xl font-extrabold leading-tight text-white sm:mt-3 sm:text-3xl">
              {story.title}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-300 sm:mt-2.5 sm:text-sm">
              {story.synopsis}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {story.chapters.length > 0 && (
              <button
                type="button"
                onClick={() => setPreviewChapterIdx(0)}
                title="Read as Novel"
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-2.5 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 sm:px-3.5"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Read as Novel</span>
              </button>
            )}
            {story.status === "published" && (
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                title="Share Story"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 p-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 sm:px-3.5 sm:py-2"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Share</span>
              </button>
            )}
            {story.can_edit && (
              <Link
                to={`/stories/edit/${story.id}`}
                title="Edit in Story Studio"
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/30 bg-violet-500/10 p-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/20 sm:px-3.5 sm:py-2"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Edit in Story Studio</span>
              </Link>
            )}
          </div>
        </div>

        {story.world_lore && (
          <div className="mt-3.5 rounded-xl border border-white/5 bg-[#0c0c14] p-3 sm:mt-5 sm:rounded-2xl sm:p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 sm:text-[11px]">
              World &amp; Setting
            </p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-300">{story.world_lore}</p>
          </div>
        )}

        {/* Original Chapters Preview Pills */}
        {story.chapters.length > 0 && (
          <div className="mt-3.5 sm:mt-5">
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400 sm:mb-2 sm:text-[11px]">
              Read Original Manuscript
            </p>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto overflow-y-hidden pb-1 sm:flex-wrap sm:gap-2 sm:overflow-visible sm:pb-0">
              {story.chapters.map((ch, idx) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setPreviewChapterIdx(previewChapterIdx === idx ? null : idx)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-medium transition sm:px-3 sm:py-1.5 sm:text-xs ${
                    previewChapterIdx === idx
                      ? "border-violet-500 bg-violet-600/20 text-white"
                      : "border-white/10 bg-[#0b0b12] text-zinc-300 hover:bg-white/5"
                  }`}
                >
                  <BookOpen className="h-3 w-3 text-violet-300 sm:h-3.5 sm:w-3.5" />
                  Ch {ch.chapter_number}: {ch.title}
                </button>
              ))}
            </div>

            {previewChapterIdx !== null && story.chapters[previewChapterIdx] && (
              <div
                className="fixed inset-0 z-50 flex flex-col bg-[#080a16]/95 backdrop-blur-md"
                role="dialog"
                aria-label="Novel Reader"
              >
                {/* Top Novel Reader Bar */}
                <div className="flex items-center justify-between gap-3 border-b border-violet-500/20 bg-[#0d1022] px-4 py-3 sm:px-8">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold uppercase tracking-wider text-amber-300">
                      {story.title} • Novel Mode
                    </p>
                    <p className="truncate text-sm font-extrabold text-white sm:text-base">
                      Chapter {story.chapters[previewChapterIdx].chapter_number}:{" "}
                      {story.chapters[previewChapterIdx].title}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewChapterIdx(null)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/35 bg-violet-500/15 px-3 py-1.5 text-xs font-bold text-violet-100 hover:bg-violet-500/25"
                    >
                      <Clapperboard className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Recast &amp; Play</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewChapterIdx(null)}
                      title="Close Reader"
                      className="rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-300 hover:bg-white/10 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Scrollable Book Page */}
                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-8 sm:px-8 sm:py-12">
                  <article className="mx-auto max-w-2xl">
                    <p className="text-xs font-bold uppercase tracking-widest text-violet-300">
                      Chapter {story.chapters[previewChapterIdx].chapter_number} of{" "}
                      {story.chapters.length}
                    </p>
                    <h2 className="mt-2 font-editorial text-2xl font-bold text-white sm:text-4xl">
                      {story.chapters[previewChapterIdx].title}
                    </h2>
                    <div className="my-6 h-px bg-violet-500/20" />
                    {story.chapters[previewChapterIdx].content_html ? (
                      <div
                        className="tiptap-doc space-y-5 font-editorial text-[16px] leading-[1.9] text-zinc-200 sm:text-[18px]"
                        dangerouslySetInnerHTML={{
                          __html: story.chapters[previewChapterIdx].content_html,
                        }}
                      />
                    ) : (
                      <div className="space-y-5 whitespace-pre-wrap font-editorial text-[16px] leading-[1.9] text-zinc-200 sm:text-[18px]">
                        {story.chapters[previewChapterIdx].content_text ||
                          "This chapter has no text yet."}
                      </div>
                    )}

                    {/* Chapter Prev / Next Navigation */}
                    <div className="mt-12 flex items-center justify-between gap-3 border-t border-violet-500/20 pt-6">
                      <button
                        type="button"
                        disabled={previewChapterIdx === 0}
                        onClick={() => setPreviewChapterIdx((i) => (i !== null && i > 0 ? i - 1 : i))}
                        className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-bold text-zinc-200 hover:bg-white/10 disabled:opacity-35"
                      >
                        ← Previous Chapter
                      </button>
                      {previewChapterIdx < story.chapters.length - 1 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewChapterIdx((i) =>
                              i !== null && i < story.chapters.length - 1 ? i + 1 : i
                            )
                          }
                          className="cosmic-glow-btn rounded-xl px-4 py-2 text-xs font-bold text-white"
                        >
                          Next Chapter →
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPreviewChapterIdx(null)}
                          className="cosmic-glow-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
                        >
                          <Clapperboard className="h-3.5 w-3.5" />
                          Recast &amp; Play This Story
                        </button>
                      )}
                    </div>
                  </article>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Role Casting Board — 2-up uniform tiles + search + Main Cast windowing (scales to 20+ roles) */}
      <div className="rounded-2xl border border-white/10 bg-[#12121c] p-3.5 sm:rounded-3xl sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="min-w-0">
            <h2 className="inline-flex items-center gap-1.5 text-base font-extrabold text-white sm:gap-2 sm:text-xl">
              <Clapperboard className="h-4 w-4 text-amber-300 sm:h-5 sm:w-5" />
              Cast Characters
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-zinc-300">
                {story.roles.length}
              </span>
            </h2>
            <p className="mt-0.5 hidden text-xs text-zinc-400 sm:block">
              Swap any role with a Character Bot or step into it yourself. Unfilled roles use the
              author&apos;s defaults.
            </p>
          </div>
          {recastCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setAssignments({});
                setUserRoleId(null);
                setRoleFilter("all");
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-white/10 px-2.5 py-1 text-[11px] text-zinc-400 hover:text-white sm:px-3 sm:py-1.5 sm:text-xs"
            >
              <RotateCcw className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              <span>Reset ({recastCount})</span>
            </button>
          )}
        </div>

        {/* Role Search & Filter Row (makes 10-20+ character novels effortless) */}
        {(story.roles.length > 4 || recastCount > 0) && (
          <div className="mt-3 flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={roleSearch}
                onChange={(e) => setRoleSearch(e.target.value)}
                placeholder={`Find from ${story.roles.length} roles or characters...`}
                className="w-full rounded-xl border border-violet-400/20 bg-[#0b0d1a] py-1.5 pl-8 pr-7 text-xs text-white placeholder-zinc-500 outline-none focus:border-violet-400/60"
              />
              {roleSearch && (
                <button
                  type="button"
                  onClick={() => setRoleSearch("")}
                  aria-label="Clear role search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {recastCount > 0 && (
              <div className="inline-flex shrink-0 items-center rounded-xl border border-white/10 bg-[#0b0d1a] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setRoleFilter("all")}
                  className={`rounded-lg px-2 py-1 font-semibold transition ${
                    roleFilter === "all" ? "bg-violet-600 text-white" : "text-zinc-400"
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setRoleFilter("recast")}
                  className={`rounded-lg px-2 py-1 font-semibold transition ${
                    roleFilter === "recast" ? "bg-amber-500/30 text-amber-200" : "text-zinc-400"
                  }`}
                >
                  Recast ({recastCount})
                </button>
              </div>
            )}
          </div>
        )}

        {/* Uniform 2-Up Mobile / 3-Column Desktop Cast Grid */}
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:mt-4 sm:gap-4 lg:grid-cols-3">
          {visibleRoles.map((role) => {
            const assignedBotId = assignments[role.id] || null;
            const assignedBot = assignedBotId ? botsById.get(assignedBotId) : null;
            const isUserSlot = userRoleId === role.id;

            return (
              <div
                key={role.id}
                className={`flex h-[162px] w-full min-w-0 flex-col justify-between overflow-hidden rounded-xl border p-2.5 transition sm:h-[208px] sm:rounded-2xl sm:p-4 ${
                  assignedBot
                    ? "border-amber-400/45 bg-amber-500/[0.06]"
                    : isUserSlot
                      ? "border-violet-500/55 bg-violet-500/12"
                      : "border-white/10 bg-[#0d0d16]"
                }`}
              >
                <div className="min-h-0 flex-1 overflow-hidden">
                  {/* Top Row: Avatar + Role Badge + Status */}
                  <div className="flex items-start gap-2 sm:gap-3">
                    <img
                      src={
                        isUserSlot
                          ? avatarFor(user?.display_name || "You", user?.avatar_url)
                          : assignedBot
                            ? avatarFor(assignedBot.name, assignedBot.avatar_url)
                            : avatarFor(role.character_name)
                      }
                      alt={role.character_name}
                      className="h-9 w-9 shrink-0 rounded-lg border border-white/10 bg-zinc-900 object-cover sm:h-11 sm:w-11 sm:rounded-xl"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-zinc-200 sm:px-2 sm:text-[10px]">
                          {role.role_name}
                        </span>
                        {assignedBot ? (
                          <span className="shrink-0 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[8px] font-bold text-amber-200 sm:text-[10px]">
                            Recast
                          </span>
                        ) : isUserSlot ? (
                          <span className="shrink-0 rounded-full bg-violet-500/25 px-1.5 py-0.5 text-[8px] font-bold text-violet-200 sm:text-[10px]">
                            You
                          </span>
                        ) : null}
                      </div>
                      <h3 className="mt-1 truncate text-xs font-bold text-white sm:text-sm">
                        {isUserSlot
                          ? user?.display_name || "You"
                          : assignedBot
                            ? assignedBot.name
                            : role.character_name}
                      </h3>
                    </div>
                  </div>

                  {/* Description / Replacement Info */}
                  <p className="mt-1.5 line-clamp-2 text-[10px] leading-snug text-zinc-400 sm:mt-2.5 sm:line-clamp-3 sm:text-xs sm:leading-relaxed">
                    {assignedBot
                      ? `Replacing ${role.character_name} • ${assignedBot.tagline || assignedBot.short_description}`
                      : isUserSlot
                        ? `Stepping into ${role.character_name}'s shoes`
                        : role.role_description || role.default_personality || "Story cast member"}
                  </p>
                </div>

                {/* Compact Single-Row Role Actions */}
                <div className="mt-2 flex shrink-0 items-center gap-1 border-t border-white/5 pt-2 sm:gap-1.5 sm:pt-2.5">
                  {role.is_recastable ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setBotSearch("");
                          setSelectedBotTags([]);
                          setPickerTab("popular");
                          setPickingRole(role);
                        }}
                        title={assignedBot ? "Swap Bot" : "Cast a Platform Bot"}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-amber-400/15 px-1.5 py-1 text-[10px] font-semibold text-amber-200 hover:bg-amber-400/25 sm:rounded-xl sm:px-2.5 sm:py-1.5 sm:text-xs"
                      >
                        <Clapperboard className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
                        <span className="truncate">{assignedBot ? "Swap" : "Cast"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleUserRole(role.id)}
                        title={isUserSlot ? "Playing This Role" : "Play as This Role"}
                        className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] font-semibold transition sm:rounded-xl sm:px-2.5 sm:py-1.5 sm:text-xs ${
                          isUserSlot
                            ? "border-violet-400 bg-violet-600 text-white"
                            : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                        }`}
                      >
                        <UserCheck className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
                        <span className="truncate">{isUserSlot ? "You" : "Play"}</span>
                      </button>

                      {assignedBot && (
                        <button
                          type="button"
                          onClick={() => assignBotToRole(role.id, null)}
                          title="Reset to default character"
                          className="rounded-lg border border-white/10 p-1 text-zinc-400 hover:bg-white/10 hover:text-white sm:p-1.5"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="truncate text-[10px] text-zinc-500">Locked default</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Empty role search state */}
        {visibleRoles.length === 0 && (
          <p className="mt-3 rounded-xl border border-dashed border-white/10 py-5 text-center text-xs text-zinc-400">
            No matching roles found for &ldquo;{roleSearch}&rdquo;.
          </p>
        )}

        {/* Expand / Collapse Remaining Roles for large 5-20+ cast stories */}
        {!isFilteringRoles && filteredRoles.length > INITIAL_VISIBLE_ROLES && (
          <button
            type="button"
            onClick={() => setShowAllRoles((v) => !v)}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-violet-400/25 bg-[#0e1022] py-2 text-xs font-bold text-violet-200 transition hover:border-violet-400/50 hover:bg-violet-500/10"
          >
            <span>
              {showAllRoles
                ? "Show Main Cast Only"
                : `Show All ${filteredRoles.length} Roles (+${hiddenRolesCount} more)`}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${showAllRoles ? "rotate-180" : ""}`}
            />
          </button>
        )}

        {/* Narrative Mode + Launch */}
        <div className="mt-5 space-y-3 border-t border-white/10 pt-4 sm:mt-7 sm:space-y-4 sm:pt-6">
          {/* Mobile: dropdown mode selector */}
          <div className="sm:hidden">
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Narrative Mode
            </label>
            <CosmicSelect
              size="sm"
              ariaLabel="Narrative Mode"
              value={narrativeMode}
              onChange={(val) => setNarrativeMode(val as NarrativeMode)}
              options={NARRATIVE_MODES.map((m) => ({ value: m.id, label: m.label }))}
            />
            <p className="mt-1.5 text-[11px] leading-snug text-zinc-400">
              {NARRATIVE_MODES.find((m) => m.id === narrativeMode)?.desc}
            </p>
          </div>

          {/* Desktop: 3 mode cards */}
          <div className="hidden gap-3 sm:grid sm:grid-cols-3">
            {NARRATIVE_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setNarrativeMode(m.id)}
                className={`rounded-2xl border p-3.5 text-left transition ${
                  narrativeMode === m.id
                    ? "border-violet-500 bg-violet-500/15"
                    : "border-white/10 bg-[#0d0d16] hover:border-white/20"
                }`}
              >
                <p className="text-sm font-bold text-white">{m.label}</p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">{m.desc}</p>
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            {user && personas.length > 0 ? (
              <div className="flex items-center gap-2">
                <label className="shrink-0 text-xs font-semibold text-zinc-400">Persona:</label>
                <CosmicSelect
                  size="sm"
                  className="flex-1 sm:min-w-[180px] sm:flex-none"
                  ariaLabel="Your Persona"
                  value={selectedPersonaId}
                  onChange={setSelectedPersonaId}
                  options={[
                    { value: "", label: `Account (${user.display_name})` },
                    ...personas.map((p) => ({ value: p.id, label: p.name })),
                  ]}
                />
              </div>
            ) : (
              <div />
            )}

            <button
              type="button"
              onClick={handleLaunchStory}
              disabled={launching}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-600/25 transition hover:bg-violet-500 disabled:opacity-60 sm:w-auto sm:px-6 sm:py-3"
            >
              <Play className="h-4 w-4" />
              {launching
                ? "Raising the Curtain..."
                : user
                  ? "Launch Interactive Story"
                  : "Sign in to Play"}
            </button>
          </div>
          {error && <p className="text-xs text-rose-300">{error}</p>}
          {user && (
            <PreviousChatsDropdown
              chats={previousChats}
              onDelete={handleDeletePreviousChat}
            />
          )}
        </div>
      </div>

      {/* Original Book Affiliate + Non-Intrusive Reader AdSlot */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <BookAffiliateCard title={story.title} affiliateUrl={story.book_affiliate_url} />
        <AdSlot label="Story Page Sponsor" className={story.book_affiliate_url ? "" : "md:col-span-2"} />
      </div>

      {/* Reward Pass / Plus Unlock Modal for 3+ Recast Roles */}
      <RewardUnlockModal
        open={rewardOpen}
        reason={rewardReason}
        onClose={() => setRewardOpen(false)}
        onUnlocked={() => void handleLaunchStory()}
      />

      {/* Platform Bot Casting Picker Modal */}
      {pickingRole && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setPickingRole(null)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-violet-400/25 bg-[#12121c] shadow-2xl sm:max-h-[84vh] sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-6 sm:py-4">
              <div className="min-w-0 pr-2">
                <h3 className="truncate text-sm font-extrabold text-white sm:text-base">
                  Cast Bot as {pickingRole.role_name}
                </h3>
                <p className="truncate text-[11px] text-zinc-400 sm:text-xs">
                  Replacing default: {pickingRole.character_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickingRole(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Tabs + Search + Multi-Tag Filter */}
            <div className="space-y-2.5 border-b border-white/10 px-4 py-3 sm:space-y-3 sm:px-6 sm:py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 rounded-xl border border-violet-400/20 bg-[#0b0d1a] p-1 text-[11px] sm:text-xs">
                  {(
                    [
                      { id: "popular", label: "Popular" },
                      ...(user
                        ? [
                            { id: "mine", label: `My Bots (${myCastableBots.length})` },
                            {
                              id: "favorites",
                              label: `Saved (${favoriteCastableBots.length})`,
                            },
                          ]
                        : []),
                    ] as { id: "popular" | "mine" | "favorites"; label: string }[]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPickerTab(t.id)}
                      className={`rounded-lg px-2.5 py-1 font-semibold transition sm:px-3 ${
                        pickerTab === t.id
                          ? "bg-violet-600 text-white"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {pickerTab === "popular" && (
                  <span className="text-[11px] text-zinc-500">
                    {searchingBots ? "Searching..." : `Top ${filteredBots.length}`}
                  </span>
                )}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  value={botSearch}
                  onChange={(e) => setBotSearch(e.target.value)}
                  placeholder={
                    pickerTab === "popular"
                      ? "Search bots by name, vibe, or tag..."
                      : "Filter bots by name or tag..."
                  }
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0b0d1a] py-2 pl-9 pr-3 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>

              {/* Multi-Tag Filter Row (horizontal scroll on mobile, wrap on desktop) */}
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto overflow-y-hidden pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
                {CAST_TAG_FILTERS.map((tag) => {
                  const active = selectedBotTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleBotTag(tag)}
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize transition ${
                        active
                          ? "border-violet-400 bg-violet-600 text-white"
                          : "border-white/10 bg-[#0b0d1a] text-zinc-400 hover:border-violet-400/45 hover:text-zinc-100"
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
                {selectedBotTags.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedBotTags([])}
                    className="ml-1 shrink-0 text-[11px] font-semibold text-violet-300 hover:underline"
                  >
                    Clear ({selectedBotTags.length})
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-3.5 sm:space-y-2.5 sm:p-6">
              {filteredBots.map((bot) => (
                <button
                  key={bot.id}
                  type="button"
                  onClick={() => assignBotToRole(pickingRole.id, bot.id)}
                  className="flex w-full items-center gap-3.5 rounded-2xl border border-white/10 bg-[#0d0d16] p-3.5 text-left transition hover:border-amber-400/50 hover:bg-[#151523]"
                >
                  <img
                    src={avatarFor(bot.name, bot.avatar_url)}
                    alt={bot.name}
                    className="h-12 w-12 shrink-0 rounded-xl border border-white/10 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-bold text-white">{bot.name}</span>
                      <span className="shrink-0 text-[11px] font-semibold text-amber-300">
                        Cast →
                      </span>
                    </div>
                    <p className="line-clamp-1 text-xs text-violet-200/90">{bot.tagline}</p>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-zinc-400">
                      {bot.short_description}
                    </p>
                    {bot.tags && bot.tags.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {bot.tags.slice(0, 4).map((t) => (
                          <span
                            key={t}
                            className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-400"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </button>
              ))}
              {!searchingBots && filteredBots.length === 0 && (
                <p className="py-8 text-center text-xs text-zinc-500">
                  No matching castable character bots found. Try clearing a tag or searching a
                  different name.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
      <ShareModal
        open={shareOpen}
        title={story.title}
        subtitle={`Recast any character bot into "${story.title}" on Fablecast AI`}
        url={window.location.href}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
}
