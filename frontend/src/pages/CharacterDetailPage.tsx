import {
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Download,
  Edit3,
  MessageSquarePlus,
  Share2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CosmicSelect } from "../components/CosmicSelect";
import { PreviousChatsDropdown } from "../components/PreviousChatsDropdown";
import { ShareModal } from "../components/ShareModal";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import type { CharacterDetail, ChatSessionSummary, NarrativeMode, UserPersona } from "../types";

const NARRATIVE_MODES: { id: NarrativeMode; label: string; desc: string }[] = [
  {
    id: "split_scene",
    label: "Split Scene",
    desc: "Clean separated Character Speech bubbles + Plot/Action narration cards.",
  },
  {
    id: "user_led_plot",
    label: "User-Led Plot",
    desc: "You steer the plot & stage directions; the bot only replies with its own reactions.",
  },
  {
    id: "classic_rp",
    label: "Classic RP",
    desc: 'Single combined bubble mixing scene actions and "spoken dialogue".',
  },
];

export function CharacterDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [bot, setBot] = useState<CharacterDetail | null>(null);
  const [personas, setPersonas] = useState<UserPersona[]>([]);
  const [previousChats, setPreviousChats] = useState<ChatSessionSummary[]>([]);
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>("");
  const [narrativeMode, setNarrativeMode] = useState<NarrativeMode>("split_scene");
  const [greetingIndex, setGreetingIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api
      .getCharacter(id)
      .then((data) => setBot(data))
      .catch((err) => setError(err instanceof Error ? err.message : "Character not found."))
      .finally(() => setLoading(false));
  }, [id]);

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
      .listChats({ character_id: id })
      .then(setPreviousChats)
      .catch(() => {});
  }, [user, id]);

  const handleDeletePreviousChat = async (sessionId: string) => {
    await api.deleteChat(sessionId);
    setPreviousChats((prev) => prev.filter((c) => c.id !== sessionId));
  };

  const handleStartChat = async () => {
    if (!bot) return;
    if (!user) {
      navigate("/auth");
      return;
    }
    setStarting(true);
    setError("");
    try {
      const session = await api.createChat({
        character_id: bot.id,
        narrative_mode: narrativeMode,
        user_persona_id: selectedPersonaId || null,
        greeting_index: greetingIndex,
      });
      navigate(`/chat/${session.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start chat.");
    } finally {
      setStarting(false);
    }
  };

  const handleExportCCv2 = async () => {
    if (!bot) return;
    try {
      const card = await api.exportCCv2(bot.id);
      const blob = new Blob([JSON.stringify(card, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${bot.name.toLowerCase().replace(/\s+/g, "_")}_ccv2.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export card.");
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1600px] px-4 py-12 sm:px-7">
        <div className="h-80 animate-pulse rounded-3xl bg-[#12121c]" />
      </div>
    );
  }

  if (!bot) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-lg font-bold text-white">{error || "Character not found"}</p>
        <Link to="/" className="mt-4 inline-block text-sm text-violet-400 hover:underline">
          ← Back to Discover
        </Link>
      </div>
    );
  }

  const allGreetings = [bot.greeting, ...(bot.alternate_greetings || [])];
  const avatarSrc =
    bot.avatar_url ||
    `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(bot.name)}&backgroundColor=1e1b4b`;

  return (
    <div className="mx-auto w-full max-w-[1600px] px-3 py-3 sm:px-7 sm:py-7">
      <div className="rounded-2xl border border-white/10 bg-[#12121c] p-4 sm:rounded-3xl sm:p-8">
        <div className="flex flex-row items-start gap-3.5 sm:gap-6">
          <img
            src={avatarSrc}
            alt={bot.name}
            className="h-16 w-16 shrink-0 rounded-xl border border-white/10 bg-zinc-900 object-cover sm:h-24 sm:w-24 sm:rounded-2xl"
          />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2 sm:items-center sm:gap-3">
              <div className="min-w-0">
                <h1 className="truncate text-lg font-extrabold text-white sm:text-3xl">{bot.name}</h1>
                <p className="text-[11px] text-zinc-400 sm:text-xs">
                  @{bot.creator?.username || "creator"} • {bot.chat_count.toLocaleString()} chats
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2">
                {bot.allow_story_casting && (
                  <span
                    title="Story-Castable"
                    className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 p-1.5 text-xs font-semibold text-amber-200 sm:px-3 sm:py-1"
                  >
                    <Clapperboard className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Story-Castable</span>
                  </span>
                )}
                {bot.visibility !== "private" && (
                  <button
                    type="button"
                    onClick={() => setShareOpen(true)}
                    title="Share"
                    className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 sm:px-3 sm:py-1.5"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Share</span>
                  </button>
                )}
                {(bot.can_edit || bot.definition_public) && (
                  <button
                    type="button"
                    onClick={handleExportCCv2}
                    title="Export CCv2"
                    className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 sm:px-3 sm:py-1.5"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Export CCv2</span>
                  </button>
                )}
                {bot.can_edit && (
                  <Link
                    to={`/studio/edit/${bot.id}`}
                    title="Edit Bot"
                    className="inline-flex items-center gap-1 rounded-xl border border-violet-400/30 bg-violet-500/10 p-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/20 sm:px-3 sm:py-1.5"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Edit Bot</span>
                  </Link>
                )}
              </div>
            </div>

            {bot.tagline && (
              <p className="mt-1.5 text-xs font-semibold text-violet-200 sm:mt-2 sm:text-sm">
                {bot.tagline}
              </p>
            )}
            {bot.short_description && (
              <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-zinc-300 sm:mt-2 sm:line-clamp-none sm:text-sm">
                {bot.short_description}
              </p>
            )}

            {bot.tags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1 sm:mt-3 sm:gap-1.5">
                {bot.tags.map((t) => (
                  <span
                    key={t}
                    className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] font-medium text-zinc-300 sm:px-2.5 sm:text-xs"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Opening Greeting Swiper */}
        <div className="mt-4 rounded-xl border border-white/10 bg-[#0b0b12] p-3.5 sm:mt-7 sm:rounded-2xl sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 sm:text-xs">
              Opening Scenario {greetingIndex + 1} of {allGreetings.length}
            </span>
            {allGreetings.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setGreetingIndex((i) => (i - 1 + allGreetings.length) % allGreetings.length)
                  }
                  className="rounded-lg border border-white/10 p-1 text-zinc-300 hover:bg-white/10"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setGreetingIndex((i) => (i + 1) % allGreetings.length)}
                  className="rounded-lg border border-white/10 p-1 text-zinc-300 hover:bg-white/10"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
          <p className="mt-2 font-editorial text-sm italic leading-relaxed text-zinc-200 sm:mt-3 sm:text-base">
            &ldquo;{allGreetings[greetingIndex]}&rdquo;
          </p>
        </div>

        {/* Launch Chat Configuration — compact segmented pill on mobile, 3 cards on desktop */}
        <div className="mt-4 space-y-3 sm:mt-6 sm:space-y-4">
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 sm:mb-2 sm:text-xs">
              Narrative Chat Style
            </p>
            {/* Mobile compact segmented selector */}
            <div className="sm:hidden">
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-violet-400/20 bg-[#0b0b12] p-1">
                {NARRATIVE_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setNarrativeMode(m.id)}
                    className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
                      narrativeMode === m.id
                        ? "bg-violet-600 text-white"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-zinc-400">
                {NARRATIVE_MODES.find((m) => m.id === narrativeMode)?.desc}
              </p>
            </div>
            {/* Desktop 3-card selector */}
            <div className="hidden grid-cols-3 gap-3 sm:grid">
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
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {user && personas.length > 0 ? (
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-zinc-400">Chat as Persona:</label>
                <CosmicSelect
                  size="sm"
                  className="min-w-[180px]"
                  ariaLabel="Chat as Persona"
                  value={selectedPersonaId}
                  onChange={setSelectedPersonaId}
                  options={[
                    { value: "", label: `Account Name (${user.display_name})` },
                    ...personas.map((p) => ({
                      value: p.id,
                      label: `${p.name}${p.is_default ? " (Default)" : ""}`,
                    })),
                  ]}
                />
              </div>
            ) : (
              <div />
            )}

            <button
              type="button"
              onClick={handleStartChat}
              disabled={starting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-violet-600/25 transition hover:bg-violet-500 disabled:opacity-60"
            >
              <MessageSquarePlus className="h-4 w-4" />
              {starting
                ? "Opening Scene..."
                : user
                  ? `Start Chat with ${bot.name}`
                  : "Sign in to Chat"}
            </button>
          </div>
          {error && <p className="text-xs text-rose-300">{error}</p>}
        </div>

        {/* Previous Chats Dropdown */}
        {user && (
          <PreviousChatsDropdown
            chats={previousChats}
            onDelete={handleDeletePreviousChat}
          />
        )}

        {/* Public Dossier if definition_public or owner */}
        {(bot.personality_traits || bot.backstory || bot.speaking_style) && (
          <div className="mt-8 grid grid-cols-1 gap-4 border-t border-white/10 pt-6 sm:grid-cols-2">
            {bot.personality_traits && (
              <div className="rounded-2xl border border-white/5 bg-[#0d0d16] p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-violet-300">
                  Personality
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">
                  {bot.personality_traits}
                </p>
              </div>
            )}
            {bot.speaking_style && (
              <div className="rounded-2xl border border-white/5 bg-[#0d0d16] p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Speaking Style
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">
                  {bot.speaking_style}
                </p>
              </div>
            )}
            {bot.backstory && (
              <div className="rounded-2xl border border-white/5 bg-[#0d0d16] p-4 sm:col-span-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Backstory
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">{bot.backstory}</p>
              </div>
            )}
          </div>
        )}
      </div>

      <ShareModal
        open={shareOpen}
        title={bot.name}
        subtitle={bot.tagline || `Chat with ${bot.name} on Fablecast AI`}
        url={window.location.href}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
}
