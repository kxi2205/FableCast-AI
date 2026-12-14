import {
  ArrowLeft,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clapperboard,
  Crown,
  ExternalLink,
  FastForward,
  Feather,
  Globe,
  Heart,
  Lock,
  MessageCircle,
  Pencil,
  Pin,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Trash2,
  Unlock,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AdSlot } from "../components/AdSlot";
import { ChatBubble, type ChatBubbleActions } from "../components/ChatBubble";
import { CosmicSelect } from "../components/CosmicSelect";
import { InfoTooltip } from "../components/InfoTooltip";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import type {
  ChatMessage,
  ChatSessionDetail,
  NarrativeMode,
  SessionMemoryOverview,
  UserPersona,
} from "../types";

const MODE_OPTIONS: { id: NarrativeMode; label: string; hint: string }[] = [
  {
    id: "split_scene",
    label: "Split Scene",
    hint: "Speech bubbles + separate Plot/Action cards",
  },
  {
    id: "user_led_plot",
    label: "User-Led Plot",
    hint: "You steer the plot; character only reacts",
  },
  {
    id: "classic_rp",
    label: "Classic RP",
    hint: 'Single combined bubble for actions & "dialogue"',
  },
];

function renderBoldInline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-zinc-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderMemoryContent(content: string) {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div className="mt-2 space-y-1.5 leading-relaxed text-zinc-300">
      {lines.map((line, idx) => {
        const isBullet = /^[-*•]\s+/.test(line);
        const cleaned = isBullet ? line.replace(/^[-*•]\s+/, "") : line;
        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400/80" />
              <span>{renderBoldInline(cleaned)}</span>
            </div>
          );
        }
        return <p key={idx}>{renderBoldInline(cleaned)}</p>;
      })}
    </div>
  );
}

export function ChatPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const feedRef = useRef<HTMLDivElement>(null);
  const [toastMsg, setToastMsg] = useState("");

  const [session, setSession] = useState<ChatSessionDetail | null>(null);
  const [personas, setPersonas] = useState<UserPersona[]>([]);
  const [input, setInput] = useState("");
  const [userInputType, setUserInputType] = useState<"speech" | "narration" | "classic_rp">(
    "speech"
  );
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [switchingVariant, setSwitchingVariant] = useState(false);
  const [retryLimitHit, setRetryLimitHit] = useState(false);
  const [providerUsed, setProviderUsed] = useState("");
  const [error, setError] = useState("");

  // RAG Memory Drawer & Live Preview
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [memoryOverview, setMemoryOverview] = useState<SessionMemoryOverview | null>(null);
  const [pinTitle, setPinTitle] = useState("");
  const [pinContent, setPinContent] = useState("");
  const [memoryBusy, setMemoryBusy] = useState(false);

  // Publish Playthrough Modal & Mobile Scene Drawer
  const [publishOpen, setPublishOpen] = useState(false);
  const [scenePanelOpen, setScenePanelOpen] = useState(false);
  const [choicesExpanded, setChoicesExpanded] = useState(true);
  const [affinityFlash, setAffinityFlash] = useState<{ delta: number; key: number } | null>(null);
  const [pubTitle, setPubTitle] = useState("");
  const [pubSummary, setPubSummary] = useState("");
  const [publishing, setPublishing] = useState(false);

  const loadMemory = async (sid: string) => {
    try {
      setMemoryOverview(await api.getSessionMemory(sid));
    } catch {
      // ignore quietly
    }
  };

  useEffect(() => {
    if (!sessionId) return;
    setLoading(true);
    api
      .getChat(sessionId)
      .then((data) => {
        setSession(data);
        setProviderUsed(data.active_provider);
        setUserInputType(data.narrative_mode === "classic_rp" ? "classic_rp" : "speech");
        setPubTitle(data.published_title || data.title);
        setPubSummary(data.published_summary || "");
        void loadMemory(data.id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Chat not found."))
      .finally(() => setLoading(false));
  }, [sessionId]);

  useEffect(() => {
    if (!user) return;
    api.listPersonas().then(setPersonas).catch(() => {});
  }, [user]);

  useEffect(() => {
    const el = feedRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  }, [session?.messages.length, sending]);

  const handleModeChange = async (nextMode: NarrativeMode) => {
    if (!session) return;
    try {
      const updated = await api.updateChat(session.id, { narrative_mode: nextMode });
      setSession(updated);
      setUserInputType(nextMode === "classic_rp" ? "classic_rp" : "speech");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change mode.");
    }
  };

  const handlePersonaChange = async (personaId: string) => {
    if (!session) return;
    try {
      const updated = await api.updateChat(session.id, {
        user_persona_id: personaId || null,
      });
      setSession(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update persona.");
    }
  };

  const submitMessageText = async (
    rawText: string,
    clearInput = false,
    overrideMessageType?: "speech" | "narration" | "classic_rp"
  ) => {
    if (!session || !rawText.trim() || sending) return;

    const text = rawText.trim();
    const resolvedMsgType =
      overrideMessageType ||
      (session.narrative_mode === "classic_rp" ? "classic_rp" : userInputType);
    const activePersona = personas.find((p) => p.id === session.user_persona_id);
    const speakerName = activePersona?.name || user?.display_name || "You";
    const tempId = `optimistic-${Date.now()}`;

    const optimisticUserMsg: ChatMessage = {
      id: tempId,
      session_id: session.id,
      turn_group_id: tempId,
      sequence_index: 0,
      sender_type: "user",
      message_type: resolvedMsgType,
      speaker_name: speakerName,
      content: text,
      created_at: new Date().toISOString(),
    };

    // Instant optimistic display before reply arrives
    if (clearInput) setInput("");
    setError("");
    setSending(true);
    setSession((prev) =>
      prev ? { ...prev, messages: [...prev.messages, optimisticUserMsg] } : prev
    );

    try {
      const res = await api.sendMessage(session.id, {
        content: text,
        message_type: resolvedMsgType,
      });
      setProviderUsed(res.provider_used);
      setRetryLimitHit(false);
      setSession((prev) =>
        prev
          ? {
              ...prev,
              messages: [
                ...prev.messages.filter((m) => m.id !== tempId),
                res.user_message,
                ...res.assistant_messages,
              ],
              last_turn_group_id: res.assistant_messages[0]?.turn_group_id ?? null,
              last_turn_variant_index: 0,
              last_turn_variant_count: 1,
              affinity_score: res.affinity_score ?? prev.affinity_score,
              affinity_stage: res.affinity_stage ?? prev.affinity_stage,
              affinity_next_milestone: res.affinity_next_milestone ?? prev.affinity_next_milestone,
              suggested_choices: res.suggested_choices ?? prev.suggested_choices,
              character_secrets: res.character_secrets ?? prev.character_secrets,
            }
          : prev
      );
      if (res.affinity_delta && res.affinity_delta !== 0) {
        const key = Date.now();
        setAffinityFlash({ delta: res.affinity_delta, key });
        window.setTimeout(() => {
          setAffinityFlash((curr) => (curr && curr.key === key ? null : curr));
        }, 2600);
      }
      if (res.newly_unlocked_secret) {
        showToast(`Secret Unlocked: ${res.newly_unlocked_secret}`);
      }
      if (memoryOpen || (session.messages.length > 0 && session.messages.length % 8 === 0)) {
        void loadMemory(session.id);
      }
    } catch (err) {
      setSession((prev) =>
        prev ? { ...prev, messages: prev.messages.filter((m) => m.id !== tempId) } : prev
      );
      if (clearInput) setInput(text);
      setError(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitMessageText(input, true);
  };

  const handlePinMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !pinContent.trim()) return;
    setMemoryBusy(true);
    try {
      await api.pinSessionMemory(session.id, {
        title: pinTitle.trim() || "Pinned Canon Note",
        content: pinContent.trim(),
      });
      setPinTitle("");
      setPinContent("");
      await loadMemory(session.id);
    } finally {
      setMemoryBusy(false);
    }
  };

  const handleConsolidateMemory = async () => {
    if (!session) return;
    setMemoryBusy(true);
    setError("");
    try {
      await api.consolidateSessionMemory(session.id);
      await loadMemory(session.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not consolidate memory yet.");
    } finally {
      setMemoryBusy(false);
    }
  };

  const handleDeleteMemory = async (chunkId: string) => {
    if (!session) return;
    await api.deleteSessionMemory(session.id, chunkId);
    await loadMemory(session.id);
  };

  const handleChapterChange = async (nextIdx: number) => {
    if (!session || !session.story_chapters?.length) return;
    if (nextIdx < 0 || nextIdx >= session.story_chapters.length) return;
    try {
      const updated = await api.updateChat(session.id, { current_chapter_index: nextIdx });
      setSession(updated);
      showToast(`Switched to Chapter ${session.story_chapters[nextIdx].chapter_number}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not switch chapter.");
    }
  };

  const handleAdvanceScene = async () => {
    if (!session || sending) return;
    setError("");
    setSending(true);
    try {
      const res = await api.sendMessage(session.id, {
        content: "*Watches quietly as the scene unfolds and waits for the next event to happen.*",
        message_type: "narration",
      });
      setProviderUsed(res.provider_used);
      setRetryLimitHit(false);
      setSession((prev) =>
        prev
          ? {
              ...prev,
              messages: [...prev.messages, res.user_message, ...res.assistant_messages],
              last_turn_group_id: res.assistant_messages[0]?.turn_group_id ?? null,
              last_turn_variant_index: 0,
              last_turn_variant_count: 1,
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not advance scene.");
    } finally {
      setSending(false);
    }
  };

  const handleRegenerate = async () => {
    if (!session || regenerating || sending || switchingVariant) return;
    const isPlus = user?.plan_tier === "plus";
    const freeLimit = session.free_retry_limit ?? 20;
    const retriesUsed = Math.max(0, (session.last_turn_variant_count ?? 1) - 1);
    if (!isPlus && retriesUsed >= freeLimit) {
      setRetryLimitHit(true);
      return;
    }

    setRegenerating(true);
    setError("");
    setRetryLimitHit(false);
    try {
      await api.regenerateTurn(session.id);
      setSession(await api.getChat(session.id));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not retry response.";
      if (msg.toLowerCase().includes("plus") || msg.toLowerCase().includes("retries")) {
        setRetryLimitHit(true);
      } else {
        setError(msg);
      }
    } finally {
      setRegenerating(false);
    }
  };

  const handleSwitchVariant = async (nextIdx: number) => {
    if (!session || !session.last_turn_group_id || switchingVariant || regenerating || sending) {
      return;
    }
    const count = session.last_turn_variant_count ?? 1;
    if (nextIdx < 0 || nextIdx >= count) return;
    setSwitchingVariant(true);
    setError("");
    try {
      const updated = await api.switchTurnVariant(session.id, session.last_turn_group_id, nextIdx);
      setSession(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not switch response.");
    } finally {
      setSwitchingVariant(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !pubTitle.trim()) return;
    setPublishing(true);
    setError("");
    try {
      await api.publishPlaythrough(session.id, {
        published_title: pubTitle.trim(),
        published_summary: pubSummary.trim(),
      });
      setSession(await api.getChat(session.id));
      setPublishOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish playthrough.");
    } finally {
      setPublishing(false);
    }
  };

  const handleUnpublish = async () => {
    if (!session) return;
    await api.unpublishPlaythrough(session.id);
    setSession(await api.getChat(session.id));
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? "" : curr));
    }, 2600);
  };

  const messageActions: ChatBubbleActions = {
    onEdit: async (msg, newContent) => {
      if (!session) return;
      setError("");
      try {
        const updated = await api.editMessage(session.id, msg.id, newContent);
        setSession(updated);
        showToast("Message updated");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not edit message.");
      }
    },
    onDelete: async (msg) => {
      if (!session) return;
      setError("");
      try {
        const updated = await api.deleteMessage(session.id, msg.id);
        setSession(updated);
        showToast("Message removed");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not remove message.");
      }
    },
    onRewind: async (msg) => {
      if (!session) return;
      if (!window.confirm("Rewind to this message? All messages after it will be deleted.")) {
        return;
      }
      setError("");
      try {
        const updated = await api.rewindToMessage(session.id, msg.id);
        setSession(updated);
        showToast("Rewound chat to selected message");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not rewind chat.");
      }
    },
    onBranch: async (msg) => {
      if (!session) return;
      setError("");
      try {
        const branched = await api.branchChatFromMessage(session.id, msg.id);
        showToast("Started a new chat from here");
        navigate(`/chat/${branched.id}`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not start new chat from here.");
      }
    },
    onPin: async (msg) => {
      if (!session) return;
      setError("");
      try {
        const title = `Pinned from ${msg.speaker_name || "Chat"}`.slice(0, 120);
        const content = msg.content.slice(0, 1950);
        await api.pinSessionMemory(session.id, { title, content });
        if (memoryOpen) {
          setMemoryOverview(await api.getSessionMemory(session.id));
        }
        showToast("Pinned to Storyline Memory");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not pin message.");
      }
    },
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1600px] px-4 py-8 sm:px-7">
        <div className="h-[75vh] animate-pulse rounded-3xl bg-[#14172e]/70" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-lg font-bold text-white">{error || "Chat not found"}</p>
        <Link to="/" className="mt-3 inline-block text-sm text-violet-300 hover:underline">
          ← Back to Discover
        </Link>
      </div>
    );
  }

  const isStory = session.mode === "story_playthrough";
  const sceneTitle = isStory
    ? session.story?.title || session.title
    : session.character?.name || "Character";
  const defaultAvatar =
    session.character?.avatar_url ||
    `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(sceneTitle)}&backgroundColor=1e1b4b`;

  const castByRole = new Map(session.active_cast.map((c, idx) => [c.role_id, { c, idx }]));
  const castByName = new Map(
    session.active_cast.map((c, idx) => [c.active_name.toLowerCase(), { c, idx }])
  );
  const activePersonaObj = personas.find((p) => p.id === session.user_persona_id);
  const activeUserAvatar = activePersonaObj?.avatar_url || user?.avatar_url || undefined;
  const hasUserMessages = session.messages.some((m) => m.sender_type === "user");
  const isPlusUser = user?.plan_tier === "plus";
  const variantCount = session.last_turn_variant_count ?? 1;
  const activeVariantIdx = session.last_turn_variant_index ?? 0;
  const freeRetryLimit = session.free_retry_limit ?? 20;
  const retriesUsed = Math.max(0, variantCount - 1);
  const atFreeRetryCap = !isPlusUser && retriesUsed >= freeRetryLimit;

  const resolveMessageActor = (msg: ChatMessage) => {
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

  const affinityScore = session.affinity_score ?? 15;
  const affinityStage = session.affinity_stage || "Stranger";
  const affinityPct = Math.max(0, Math.min(100, affinityScore));
  const suggestedChoices = session.suggested_choices ?? [];
  const characterSecrets = session.character_secrets ?? [];
  const unlockedSecretCount = characterSecrets.filter((s) => s.unlocked).length;

  const renderRelationshipCard = () => (
    <div className="shrink-0 rounded-2xl border border-rose-400/25 bg-gradient-to-br from-[#16122c] to-[#0e1022] px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-rose-300">
          <Heart className="h-3 w-3 fill-rose-400/30 text-rose-300" />
          Bond • {affinityStage}
        </span>
        <div className="flex items-center gap-1.5">
          {affinityFlash && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                affinityFlash.delta > 0
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-rose-500/20 text-rose-300"
              }`}
            >
              {affinityFlash.delta > 0 ? `+${affinityFlash.delta}` : affinityFlash.delta}
            </span>
          )}
          <span className="text-[11px] font-extrabold tabular-nums text-white">
            {affinityScore}/100
          </span>
        </div>
      </div>

      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-rose-500 via-fuchsia-500 to-violet-400 transition-all duration-500"
          style={{ width: `${affinityPct}%` }}
        />
      </div>

      {characterSecrets.length > 0 && (
        <div className="mt-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-semibold text-zinc-400">
            <span>Unlockable Secrets</span>
            <span className="text-rose-200">
              {unlockedSecretCount}/{characterSecrets.length}
            </span>
          </div>
          {characterSecrets.map((sec) => (
            <div
              key={sec.level}
              className={`rounded-xl border px-2.5 py-1.5 text-[11px] leading-snug ${
                sec.unlocked
                  ? "border-rose-400/30 bg-rose-500/10 text-zinc-200"
                  : "border-white/10 bg-black/25 text-zinc-500"
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1 font-bold text-zinc-200">
                  {sec.unlocked ? (
                    <Unlock className="h-3 w-3 text-rose-300" />
                  ) : (
                    <Lock className="h-3 w-3 text-zinc-500" />
                  )}
                  <span className={sec.unlocked ? "text-rose-100" : "text-zinc-400"}>
                    {sec.title}
                  </span>
                </span>
                {!sec.unlocked && (
                  <span className="shrink-0 text-[9px] font-bold uppercase text-zinc-500">
                    Lv.{sec.required_affinity}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[10px] leading-relaxed">{sec.content}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto grid h-full w-full max-w-[1600px] grid-cols-1 gap-0 overflow-hidden px-0 py-0 sm:gap-3 sm:px-5 sm:py-2.5 lg:grid-cols-12 lg:gap-4">
      {/* Main Chat / Roleplay Column */}
      <div className="cosmic-card flex min-h-0 flex-col overflow-hidden rounded-none border-x-0 border-b-0 sm:rounded-3xl sm:border lg:col-span-8 xl:col-span-9">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-violet-500/15 bg-[#12152a]/90 px-2.5 py-2 sm:px-5 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link
              to={
                isStory && session.story_id
                  ? `/stories/${session.story_id}`
                  : session.character_id
                    ? `/characters/${session.character_id}`
                    : "/"
              }
              title="Back"
              className="shrink-0 rounded-xl border border-violet-400/20 bg-white/5 p-1.5 text-zinc-300 hover:border-violet-400/50 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            {!isStory && (
              <img
                src={defaultAvatar}
                alt={sceneTitle}
                className="h-8 w-8 shrink-0 rounded-full border-2 border-violet-400/35 object-cover sm:h-10 sm:w-10"
              />
            )}
            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold text-white sm:text-lg">{sceneTitle}</h1>
              <p className="truncate text-[10px] text-zinc-400 sm:text-xs">
                {isStory
                  ? `${session.story?.genre?.toUpperCase() || "STORY"} • ${session.active_cast.length} Cast`
                  : session.character?.tagline || "Interactive roleplay"}
              </p>
            </div>
          </div>

          {/* Quick Actions (Mobile Affinity + Scene/Cast + Memory + Publish) */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setScenePanelOpen(true)}
              title={`Bond: ${affinityStage} (${affinityScore}/100) — tap for secrets & scene`}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-400/30 bg-rose-500/15 px-2 py-1.5 text-[11px] font-bold text-rose-200 hover:border-rose-400/60 lg:hidden"
            >
              <Heart className="h-3.5 w-3.5 fill-rose-400/35 text-rose-300" />
              <span className="tabular-nums">{affinityScore}</span>
            </button>

            <button
              type="button"
              onClick={() => setScenePanelOpen(true)}
              title="Scene, Cast & Mode Settings"
              className="inline-flex items-center gap-1 rounded-xl border border-violet-400/25 bg-[#191d3a] p-1.5 text-xs font-semibold text-violet-100 hover:border-violet-400/60 sm:p-2 lg:hidden"
            >
              <SlidersHorizontal className="h-4 w-4 text-violet-300" />
            </button>

            <div className="inline-flex items-center rounded-xl border border-violet-400/25 bg-[#191d3a] text-xs font-semibold text-violet-100 transition hover:border-violet-400/60">
              <button
                type="button"
                onClick={() => setMemoryOpen(true)}
                title="Storyline Memory"
                className="inline-flex items-center gap-1.5 p-1.5 sm:py-1.5 sm:pl-3 sm:pr-0.5"
              >
                <Brain className="h-4 w-4 text-violet-300 sm:h-3.5 sm:w-3.5" />
                <span className="hidden sm:inline">Memory</span>
              </button>
              <span className="hidden items-center pr-2.5 sm:inline-flex">
                <InfoTooltip
                  align="right"
                  text="Open Storyline Memory to view what the AI remembers in this chat, pin important facts or promises, and save scene recaps so continuity never breaks."
                />
              </span>
            </div>

            <button
              type="button"
              onClick={() => setPublishOpen(true)}
              title={session.is_published ? "Published" : "Publish"}
              className={`inline-flex items-center gap-1.5 rounded-xl p-1.5 text-xs font-bold transition sm:px-3 sm:py-1.5 ${
                session.is_published
                  ? "border border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                  : "cosmic-glow-btn text-white"
              }`}
            >
              <Globe className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">
                {session.is_published ? "Published" : "Publish"}
              </span>
            </button>
          </div>
        </div>

        {/* Busy Fallback Strip (only shown if all live AI providers momentarily fail) */}
        {(providerUsed === "demo" || session.active_provider === "demo") && (
          <div className="border-b border-amber-400/20 bg-amber-500/10 px-4 py-1.5 text-center text-[11px] text-amber-200">
            AI servers are momentarily busy — tap <strong>Retry Response</strong> in a few seconds for a fresh live reply.
          </div>
        )}

        {/* Messages Feed (only scrollable region on chat screen) */}
        <div
          ref={feedRef}
          className="min-h-0 flex-1 space-y-3 overflow-y-auto px-2.5 py-3 sm:space-y-4 sm:px-6 sm:py-5"
        >
          {session.messages.map((msg, idx) => {
            const actor = resolveMessageActor(msg);
            return (
              <ChatBubble
                key={msg.id}
                message={msg}
                characterAvatar={actor.avatar}
                userAvatar={activeUserAvatar}
                roleBadge={actor.roleBadge}
                colorIndex={actor.colorIndex}
                actions={messageActions}
                canRewind={idx < session.messages.length - 1}
              />
            );
          })}

          {toastMsg && (
            <div className="pointer-events-none fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full border border-violet-400/40 bg-[#171a30]/95 px-4 py-1.5 text-xs font-semibold text-violet-100 shadow-2xl backdrop-blur-xl">
              {toastMsg}
            </div>
          )}

          {sending && (
            <div className="flex items-center gap-3" aria-label="Typing">
              {!isStory && (
                <img
                  src={defaultAvatar}
                  alt={sceneTitle}
                  className="h-10 w-10 shrink-0 rounded-full border-2 border-violet-400/35 object-cover"
                />
              )}
              <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-violet-400/25 bg-[#181b34]/90 px-4 py-3.5">
                <span className="h-2 w-2 animate-bounce rounded-full bg-violet-300 [animation-delay:-0.3s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-violet-300 [animation-delay:-0.15s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-violet-300" />
              </div>
            </div>
          )}
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="border-t border-violet-500/15 bg-[#111428]/95 px-2.5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-4"
        >
          {error && (
            <div className="mb-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-200 sm:mb-2.5 sm:py-2">
              {error}
            </div>
          )}

          {retryLimitHit && (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2 text-xs text-amber-100 sm:mb-2.5 sm:px-3.5 sm:py-2.5">
              <div className="flex items-center gap-2">
                <Crown className="h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  Free plan includes up to <strong>{freeRetryLimit} retries</strong> per response.
                  Upgrade to <strong>Lunafable Plus</strong> for unlimited retries.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  to="/plus"
                  className="rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-bold text-zinc-950 hover:bg-amber-300"
                >
                  Upgrade →
                </Link>
                <button
                  type="button"
                  onClick={() => setRetryLimitHit(false)}
                  className="rounded p-1 text-amber-200/70 hover:text-white"
                  aria-label="Dismiss"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Visual-Novel Quick Choice Buttons (1-tap Otome choices — optional, user can still type freely) */}
          {suggestedChoices.length > 0 && !sending && (
            <div className="mb-2">
              <div className="mb-1 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setChoicesExpanded((v) => !v)}
                  className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-violet-300/90 hover:text-violet-200"
                >
                  <span>Quick Choices</span>
                  {choicesExpanded ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronUp className="h-3 w-3" />
                  )}
                </button>
                {affinityFlash && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      affinityFlash.delta > 0
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-rose-500/20 text-rose-300"
                    }`}
                  >
                    Bond {affinityFlash.delta > 0 ? `+${affinityFlash.delta}` : affinityFlash.delta}
                  </span>
                )}
              </div>
              {choicesExpanded && (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  {suggestedChoices.slice(0, 3).map((choice, idx) => {
                    const label = typeof choice === "string" ? choice : choice.label;
                    const fullMsg = typeof choice === "string" ? choice : choice.message;
                    return (
                      <div
                        key={idx}
                        className="group flex items-stretch overflow-hidden rounded-xl border border-violet-400/25 bg-[#141833]/90 transition hover:border-fuchsia-400/60 hover:bg-[#1b2046]"
                      >
                        <button
                          type="button"
                          disabled={sending || regenerating}
                          onClick={() => void submitMessageText(fullMsg, false, "classic_rp")}
                          title={fullMsg}
                          className="flex flex-1 items-start gap-2 px-2.5 py-2 text-left text-[11px] font-medium leading-snug text-zinc-200 hover:text-white active:scale-[0.99] disabled:opacity-50 sm:text-xs"
                        >
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-violet-500/25 text-[10px] font-extrabold text-violet-200 group-hover:bg-fuchsia-500/35">
                            {idx + 1}
                          </span>
                          <span className="line-clamp-2">{label}</span>
                        </button>
                        <button
                          type="button"
                          disabled={sending || regenerating}
                          onClick={() => setInput(fullMsg)}
                          title="Edit this dialogue & scene in the box before sending"
                          className="flex shrink-0 items-center justify-center border-l border-violet-400/15 px-2 text-zinc-400 transition hover:bg-white/5 hover:text-violet-200 disabled:opacity-40"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="mb-2 flex items-center justify-between gap-1.5 sm:mb-2.5 sm:gap-2">
            {session.narrative_mode !== "classic_rp" ? (
              <div className="inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-violet-400/20 bg-[#0c0e1e] p-0.5 text-[11px] sm:gap-1">
                <button
                  type="button"
                  onClick={() => setUserInputType("speech")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold transition sm:px-2.5 ${
                    userInputType === "speech"
                      ? "bg-violet-600 text-white"
                      : "text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  <MessageCircle className="h-3 w-3" />
                  <span className="sm:hidden">Speak</span>
                  <span className="hidden sm:inline">Speak Dialogue</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUserInputType("narration")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold transition sm:px-2.5 ${
                    userInputType === "narration"
                      ? "bg-amber-500/25 text-amber-200"
                      : "text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  <Feather className="h-3 w-3" />
                  <span className="sm:hidden">Direct</span>
                  <span className="hidden sm:inline">Direct Plot / Action</span>
                </button>
              </div>
            ) : (
              <span className="inline-flex min-w-0 items-center gap-1 truncate text-[10px] text-zinc-400 sm:text-[11px]">
                <Clapperboard className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span className="truncate sm:hidden">&ldquo;quotes&rdquo; or *actions*</span>
                <span className="hidden sm:inline">
                  Write naturally — use &ldquo;quotes&rdquo; for speech or *asterisks* for actions
                </span>
              </span>
            )}

            {isStory && (
              <button
                type="button"
                onClick={handleAdvanceScene}
                disabled={sending || regenerating || switchingVariant}
                title="Let the cast & story advance the next plot beat"
                className="inline-flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50 sm:gap-1.5 sm:px-3"
              >
                <FastForward className="h-3 w-3" />
                <span className="sm:hidden">Continue</span>
                <span className="hidden sm:inline">Advance Scene</span>
              </button>
            )}

            {hasUserMessages && (
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                {session.last_turn_group_id && variantCount > 1 && (
                  <div className="inline-flex items-center gap-0.5 rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-1 py-0.5 text-[10px] font-semibold text-zinc-200 sm:gap-1 sm:px-1.5 sm:text-[11px]">
                    <button
                      type="button"
                      onClick={() => handleSwitchVariant(activeVariantIdx - 1)}
                      disabled={activeVariantIdx <= 0 || switchingVariant || regenerating || sending}
                      title="Previous response"
                      className="rounded-lg p-0.5 text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-30 sm:p-1"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[2.2rem] text-center tabular-nums text-violet-200 sm:min-w-[3.2rem]">
                      {activeVariantIdx + 1}/{variantCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSwitchVariant(activeVariantIdx + 1)}
                      disabled={
                        activeVariantIdx >= variantCount - 1 ||
                        switchingVariant ||
                        regenerating ||
                        sending
                      }
                      title="Next response"
                      className="rounded-lg p-0.5 text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-30 sm:p-1"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {atFreeRetryCap ? (
                  <Link
                    to="/plus"
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-400/40 bg-amber-400/15 px-2 py-1 text-[10px] font-bold text-amber-200 transition hover:bg-amber-400/25 sm:gap-1.5 sm:px-3 sm:text-[11px]"
                  >
                    <Crown className="h-3 w-3" />
                    <span className="sm:hidden">Plus</span>
                    <span className="hidden sm:inline">
                      Plus for More Retries ({retriesUsed}/{freeRetryLimit})
                    </span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={handleRegenerate}
                    disabled={regenerating || sending || switchingVariant}
                    title="Retry Response"
                    className="inline-flex items-center gap-1 rounded-xl border border-violet-400/25 bg-[#191d3a] px-2 py-1 text-[11px] font-semibold text-violet-200 transition hover:border-violet-400/60 disabled:opacity-50 sm:gap-1.5 sm:px-3"
                  >
                    <RefreshCw className={`h-3 w-3 ${regenerating ? "animate-spin" : ""}`} />
                    <span className="sm:hidden">Retry</span>
                    <span className="hidden sm:inline">Retry Response</span>
                    {!isPlusUser && retriesUsed > 0 && (
                      <span className="hidden text-[10px] text-zinc-400 sm:inline">
                        ({retriesUsed}/{freeRetryLimit})
                      </span>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-end gap-2 sm:gap-2.5">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend(e);
                }
              }}
              placeholder={
                session.narrative_mode === "classic_rp"
                  ? `Write actions and "dialogue"...`
                  : userInputType === "narration"
                    ? `Direct the next plot beat...`
                    : `Say something in-character...`
              }
              className="max-h-32 min-h-[42px] flex-1 resize-none rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-[13px] text-white placeholder-zinc-500 outline-none focus:border-violet-400/70 sm:max-h-36 sm:rounded-2xl sm:px-4 sm:py-2.5 sm:text-sm"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              title="Send message"
              className="cosmic-glow-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white transition disabled:opacity-40 sm:h-11 sm:w-11 sm:rounded-2xl"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>

      {/* Right "Active Scene & Cast" Sidebar — compact, cleanly stacked */}
      <aside className="cosmic-card hidden h-full min-h-0 flex-col gap-3.5 overflow-y-auto rounded-3xl p-3.5 lg:col-span-4 lg:flex xl:col-span-3">
        <div className="flex shrink-0 items-center justify-between border-b border-violet-500/15 pb-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-white">
            Active Scene &amp; Cast
          </h2>
          {session.is_published && (
            <Link
              to={`/playthroughs/${session.id}`}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300 hover:underline"
            >
              View Live
              <ExternalLink className="h-3 w-3" />
            </Link>
          )}
        </div>

        {/* Active Scene Card */}
        <div className="shrink-0 rounded-2xl border border-violet-400/20 bg-[#0e1022] px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-violet-300">
              Active Scene
            </span>
          </div>
          <h3 className="mt-1 truncate text-xs font-bold text-white">{sceneTitle}</h3>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-zinc-400">
            {isStory
              ? session.story?.synopsis
              : session.character?.tagline || "1-on-1 character roleplay"}
          </p>
        </div>

        {/* V3: Live Affinity & Unlockable Character Secrets */}
        {renderRelationshipCard()}

        {/* V2: Story Chapter & Plot Beats Guide */}
        {isStory && session.story_chapters && session.story_chapters.length > 0 && (() => {
          const chIdx = Math.min(
            Math.max(0, session.current_chapter_index || 0),
            session.story_chapters.length - 1
          );
          const ch = session.story_chapters[chIdx];
          return (
            <div className="shrink-0 rounded-2xl border border-amber-400/25 bg-[#0e1022] px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  <BookOpen className="h-3 w-3" />
                  Ch {ch.chapter_number} Plot Guide
                </span>
                {session.story_chapters.length > 1 && (
                  <div className="inline-flex items-center gap-0.5 rounded-lg border border-white/10 bg-white/5 px-1 py-0.5">
                    <button
                      type="button"
                      onClick={() => handleChapterChange(chIdx - 1)}
                      disabled={chIdx === 0}
                      title="Previous Chapter"
                      className="rounded p-0.5 text-zinc-300 hover:text-white disabled:opacity-30"
                    >
                      <ChevronLeft className="h-3 w-3" />
                    </button>
                    <span className="px-1 text-[10px] font-bold text-zinc-200">
                      {chIdx + 1}/{session.story_chapters.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleChapterChange(chIdx + 1)}
                      disabled={chIdx >= session.story_chapters.length - 1}
                      title="Next Chapter"
                      className="rounded p-0.5 text-zinc-300 hover:text-white disabled:opacity-30"
                    >
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
              <p className="mt-1 truncate text-xs font-bold text-white">{ch.title}</p>
              {ch.plot_beats.length > 0 ? (
                <ul className="mt-1.5 max-h-32 space-y-1 overflow-y-auto pr-1 text-[11px] leading-snug text-zinc-300">
                  {ch.plot_beats.map((beat, bi) => (
                    <li key={bi} className="flex items-start gap-1.5">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400/80" />
                      <span>{beat}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[11px] text-zinc-400">
                  Follow the cast or tap <strong>Advance Scene</strong> to move the story forward.
                </p>
              )}
            </div>
          );
        })()}

        {/* Cast in Room */}
        <div className="shrink-0">
          <p className="mb-1.5 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            <Users className="h-3 w-3 text-violet-300" />
            Cast in Room
          </p>
          <div className={`space-y-1.5 ${isStory && session.active_cast.length > 2 ? "max-h-24 overflow-y-auto pr-0.5" : ""}`}>
            {isStory ? (
              session.active_cast.map((c) => (
                <div
                  key={c.role_id}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${
                    c.is_recast
                      ? "border-amber-400/35 bg-amber-400/[0.07]"
                      : c.is_user_role
                        ? "border-violet-400/45 bg-violet-500/15"
                        : "border-white/10 bg-[#0e1022]"
                  }`}
                >
                  <img
                    src={c.avatar_url}
                    alt={c.active_name}
                    className="h-7 w-7 rounded-full border border-white/15 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-white">{c.active_name}</p>
                    <p className="truncate text-[10px] text-zinc-400">
                      {c.role_name}
                      {c.is_recast ? " • Recast Bot" : c.is_user_role ? " • You" : " • Default"}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <div className="flex items-center gap-2.5 rounded-xl border border-violet-400/30 bg-[#0e1022] px-2.5 py-2">
                <img
                  src={defaultAvatar}
                  alt={sceneTitle}
                  className="h-8 w-8 rounded-full border border-violet-400/35 object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">{sceneTitle}</p>
                  <p className="text-[10px] text-emerald-300">● Active in Scene</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Narrative Control Mode */}
        <div className="shrink-0">
          <p className="mb-1.5 flex items-center text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            Narrative Mode
            <InfoTooltip
              align="right"
              text="Controls how scenes play out: Split Scene separates dialogue & scene actions, User-Led Plot lets you steer plot events while the character only reacts, and Classic RP combines *actions* and speech in one bubble."
            />
          </p>
          <div className="space-y-1">
            {MODE_OPTIONS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleModeChange(m.id)}
                className={`w-full rounded-xl border px-2.5 py-1.5 text-left transition ${
                  session.narrative_mode === m.id
                    ? "border-violet-400/60 bg-violet-500/20 text-white"
                    : "border-white/10 bg-[#0e1022] text-zinc-400 hover:border-violet-400/30 hover:text-zinc-200"
                }`}
              >
                <p className="text-xs font-bold leading-tight">{m.label}</p>
                <p className="truncate text-[10px] leading-tight opacity-80">{m.hint}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Active Persona Picker */}
        {personas.length > 0 && (
          <div className="shrink-0">
            <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              Your Persona
            </p>
            <CosmicSelect
              size="xs"
              ariaLabel="Your Persona"
              value={session.user_persona_id || ""}
              onChange={handlePersonaChange}
              options={[
                { value: "", label: `Account (${user?.display_name || "You"})` },
                ...personas.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
          </div>
        )}

        {/* Scene Memory Live Preview Card */}
        <div className="shrink-0 rounded-2xl border border-violet-400/25 bg-[#0e1022] px-3 py-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-violet-200">
              <Brain className="h-3.5 w-3.5" />
              Scene Memory
              <InfoTooltip
                align="right"
                text="Shows the live lore, story passages, and pinned notes keeping this conversation consistent. Click Manage to pin new canon facts or summarize the scene."
              />
            </span>
            <button
              type="button"
              onClick={() => setMemoryOpen(true)}
              className="text-[11px] font-semibold text-violet-300 hover:underline"
            >
              Manage →
            </button>
          </div>
          <p className="mt-1.5 line-clamp-4 text-[11px] leading-relaxed text-zinc-400">
            {memoryOverview?.rolling_summary
              ? memoryOverview.rolling_summary
                  .replace(/\*\*/g, "")
                  .replace(/^\s*[-*•]\s*/gm, "")
                  .replace(/\s+/g, " ")
                  .trim()
              : isStory
                ? `${memoryOverview?.story_chunks_count ?? 0} story passages & ${memoryOverview?.character_chunks_count ?? 0} cast lore notes active.`
                : `${memoryOverview?.character_chunks_count ?? 0} character lore notes active for continuity.`}
          </p>
        </div>

        {/* Non-intrusive Sidebar AdSense Slot (auto-hidden for Plus subscribers) */}
        <AdSlot
          slotId="chat-sidebar"
          label="Sponsored"
          className="mt-auto shrink-0"
        />
      </aside>

      {/* Mobile Scene, Cast & Narrative Mode Drawer */}
      {scenePanelOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={() => setScenePanelOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-sm flex-col overflow-y-auto border-l border-violet-500/25 bg-[#111428] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-violet-500/15 pb-3">
              <h2 className="text-sm font-extrabold text-white">Bond, Scene &amp; Cast</h2>
              <button
                type="button"
                onClick={() => setScenePanelOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {renderRelationshipCard()}

            <div>
              <p className="mb-2 flex items-center text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Narrative Mode
                <InfoTooltip
                  align="right"
                  text="Controls how scenes play out: Split Scene separates dialogue & scene actions, User-Led Plot lets you steer plot events while the character only reacts, and Classic RP combines *actions* and speech in one bubble."
                />
              </p>
              <CosmicSelect
                size="sm"
                ariaLabel="Narrative Mode"
                value={session.narrative_mode}
                onChange={(val) => {
                  void handleModeChange(val as NarrativeMode);
                }}
                options={MODE_OPTIONS.map((m) => ({ value: m.id, label: m.label }))}
              />
              <p className="mt-1.5 text-[11px] leading-snug text-zinc-400">
                {MODE_OPTIONS.find((m) => m.id === session.narrative_mode)?.hint}
              </p>
            </div>

            {personas.length > 0 && (
              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Your Persona
                </p>
                <CosmicSelect
                  size="sm"
                  ariaLabel="Your Persona"
                  value={session.user_persona_id || ""}
                  onChange={handlePersonaChange}
                  options={[
                    { value: "", label: `Account (${user?.display_name || "You"})` },
                    ...personas.map((p) => ({ value: p.id, label: p.name })),
                  ]}
                />
              </div>
            )}

            {isStory && session.active_cast.length > 0 && (
              <div>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Cast in Room
                </p>
                <div className="space-y-2">
                  {session.active_cast.map((c) => (
                    <div
                      key={c.role_id}
                      className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#0e1022] p-2.5"
                    >
                      <img
                        src={c.avatar_url}
                        alt={c.active_name}
                        className="h-8 w-8 rounded-full object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">{c.active_name}</p>
                        <p className="truncate text-[10px] text-zinc-400">{c.role_name}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Publish Playthrough Modal */}
      {publishOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="cosmic-card w-full max-w-lg rounded-3xl p-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-violet-300" />
                <h2 className="text-base font-extrabold text-white">
                  {session.is_published ? "Update Published Playthrough" : "Publish Playthrough"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPublishOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handlePublish} className="mt-4 space-y-4">
              <p className="text-xs leading-relaxed text-zinc-400">
                Share this chat or recast story run in the Community Reads feed with full automatic
                cast &amp; creator credits.
              </p>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Playthrough Title *
                </label>
                <input
                  required
                  value={pubTitle}
                  onChange={(e) => setPubTitle(e.target.value)}
                  placeholder="e.g., Caelum Vance Takes Over The Clockwork Masquerade"
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Teaser / Summary
                </label>
                <textarea
                  rows={3}
                  value={pubSummary}
                  onChange={(e) => setPubSummary(e.target.value)}
                  placeholder="Give readers a quick hook about what went down..."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                {session.is_published ? (
                  <button
                    type="button"
                    onClick={handleUnpublish}
                    className="text-xs font-semibold text-rose-300 hover:underline"
                  >
                    Make Private Again
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPublishOpen(false)}
                    className="rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/5"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={publishing}
                    className="cosmic-glow-btn inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold text-white disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {publishing ? "Publishing..." : "Publish to Community"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Storyline Memory & Continuity Drawer */}
      {memoryOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
          onClick={() => setMemoryOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-violet-500/25 bg-[#111428] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-violet-500/15 px-5 py-4">
              <div className="flex items-center gap-2">
                <Brain className="h-5 w-5 text-violet-300" />
                <div>
                  <h2 className="flex items-center text-sm font-extrabold text-white">
                    Storyline Memory
                    <InfoTooltip
                      align="right"
                      text="Long-term memory for this chat. Characters automatically read these lore notes, pinned facts, and recaps before replying so they stay consistent."
                    />
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Keeps plot continuity, lore &amp; pinned facts consistent.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMemoryOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-violet-400/20 bg-[#0c0e1e] p-2.5">
                  <p className="text-base font-extrabold text-amber-300">
                    {memoryOverview?.story_chunks_count ?? 0}
                  </p>
                  <p className="mt-0.5 flex items-center justify-center text-[10px] text-zinc-400">
                    Story Passages
                    <InfoTooltip
                      align="left"
                      text="Chapters or book passages active during Story Playthroughs. This stays 0 in regular 1-on-1 character chats."
                    />
                  </p>
                </div>
                <div className="rounded-xl border border-violet-400/20 bg-[#0c0e1e] p-2.5">
                  <p className="text-base font-extrabold text-violet-300">
                    {memoryOverview?.character_chunks_count ?? 0}
                  </p>
                  <p className="mt-0.5 flex items-center justify-center text-[10px] text-zinc-400">
                    Cast Lore
                    <InfoTooltip
                      align="right"
                      text="Built-in backstory and lorebook entries from the character(s) in this scene that are recalled automatically when relevant."
                    />
                  </p>
                </div>
                <div className="rounded-xl border border-violet-400/20 bg-[#0c0e1e] p-2.5">
                  <p className="text-base font-extrabold text-emerald-300">
                    {memoryOverview?.session_memories.length ?? 0}
                  </p>
                  <p className="mt-0.5 flex items-center justify-center text-[10px] text-zinc-400">
                    Saved Recaps
                    <InfoTooltip
                      align="right"
                      text="Total pinned facts and scene summaries currently saved for this specific chat."
                    />
                  </p>
                </div>
              </div>

              <form
                onSubmit={handlePinMemory}
                className="space-y-2.5 rounded-2xl border border-violet-400/25 bg-[#0c0e1e] p-4"
              >
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                  <Pin className="h-3.5 w-3.5 text-amber-300" />
                  Pin a Canon Memory
                  <InfoTooltip
                    align="right"
                    text="Type any detail you never want the character to forget—like a secret item, promise, injury, or plot twist—then click Pin Memory."
                  />
                </p>
                <input
                  value={pinTitle}
                  onChange={(e) => setPinTitle(e.target.value)}
                  placeholder="Label (e.g., Secret Alliance)"
                  className="w-full rounded-lg border border-white/10 bg-[#14172e] px-3 py-1.5 text-xs text-white outline-none"
                />
                <textarea
                  rows={2}
                  required
                  value={pinContent}
                  onChange={(e) => setPinContent(e.target.value)}
                  placeholder="Important plot fact or promise the AI should always remember..."
                  className="w-full rounded-lg border border-white/10 bg-[#14172e] px-3 py-2 text-xs text-white outline-none"
                />
                <div className="flex items-center justify-end">
                  <button
                    type="submit"
                    disabled={memoryBusy || !pinContent.trim()}
                    className="cosmic-glow-btn rounded-lg px-3.5 py-1.5 text-[11px] font-bold text-white disabled:opacity-50"
                  >
                    Pin Memory
                  </button>
                </div>
              </form>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Active Memories
                    <InfoTooltip
                      align="left"
                      text="Everything currently saved in this chat's memory. Characters read these before replying—click the trash icon on any card to make them forget it."
                    />
                  </p>
                  <div className="inline-flex items-center">
                    <button
                      type="button"
                      disabled={memoryBusy}
                      onClick={handleConsolidateMemory}
                      className="rounded-lg border border-violet-400/25 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:border-violet-400/50 hover:bg-white/10 disabled:opacity-50"
                    >
                      {memoryBusy ? "Summarizing..." : "Summarize Scene"}
                    </button>
                    <InfoTooltip
                      align="right"
                      text="Automatically reads your recent messages and saves a short recap below so the AI remembers what happened (also runs on its own every 8 messages)."
                    />
                  </div>
                </div>
                {!memoryOverview || memoryOverview.session_memories.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-zinc-500">
                    Memories auto-save every 8 messages, or click Summarize Scene / pin a fact above.
                  </p>
                ) : (
                  memoryOverview.session_memories.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-violet-400/20 bg-[#0c0e1e] p-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-bold text-white">{m.title}</span>
                          <span className="ml-1.5 rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] text-violet-200">
                            {m.chunk_type === "pinned_note" ? "Pinned" : "Recap"}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteMemory(m.id)}
                          title="Remove from memory"
                          className="text-zinc-500 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {renderMemoryContent(m.content)}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
