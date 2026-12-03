import {
  ArrowLeft,
  Clapperboard,
  Feather,
  MessageCircle,
  RefreshCw,
  Send,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChatBubble } from "../components/ChatBubble";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import type { ChatMessage, ChatSessionDetail, NarrativeMode, UserPersona } from "../types";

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
    hint: "Single combined *action* & dialogue bubble",
  },
];

export function ChatPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const { user } = useAuth();
  const bottomRef = useRef<HTMLDivElement>(null);

  const [session, setSession] = useState<ChatSessionDetail | null>(null);
  const [personas, setPersonas] = useState<UserPersona[]>([]);
  const [input, setInput] = useState("");
  const [userInputType, setUserInputType] = useState<"speech" | "narration" | "classic_rp">(
    "speech"
  );
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [providerUsed, setProviderUsed] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!sessionId) return;
    setLoading(true);
    api
      .getChat(sessionId)
      .then((data) => {
        setSession(data);
        setProviderUsed(data.active_provider);
        setUserInputType(data.narrative_mode === "classic_rp" ? "classic_rp" : "speech");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Chat not found."))
      .finally(() => setLoading(false));
  }, [sessionId]);

  useEffect(() => {
    if (!user) return;
    api.listPersonas().then(setPersonas).catch(() => {});
  }, [user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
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

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !input.trim() || sending) return;

    const text = input.trim();
    const resolvedMsgType =
      session.narrative_mode === "classic_rp" ? "classic_rp" : userInputType;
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

    // Show user's message immediately before waiting for the reply
    setInput("");
    setError("");
    setSending(true);
    setSession((prev) =>
      prev
        ? {
            ...prev,
            messages: [...prev.messages, optimisticUserMsg],
          }
        : prev
    );

    try {
      const res = await api.sendMessage(session.id, {
        content: text,
        message_type: resolvedMsgType,
      });
      setProviderUsed(res.provider_used);
      setSession((prev) =>
        prev
          ? {
              ...prev,
              messages: [
                ...prev.messages.filter((m) => m.id !== tempId),
                res.user_message,
                ...res.assistant_messages,
              ],
            }
          : prev
      );
    } catch (err) {
      setSession((prev) =>
        prev
          ? {
              ...prev,
              messages: prev.messages.filter((m) => m.id !== tempId),
            }
          : prev
      );
      setInput(text);
      setError(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleRegenerate = async () => {
    if (!session || regenerating || sending) return;
    setRegenerating(true);
    setError("");
    try {
      const freshBlocks = await api.regenerateTurn(session.id);
      const refreshed = await api.getChat(session.id);
      setSession(refreshed);
      if (freshBlocks.length === 0) return;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not regenerate reply.");
    } finally {
      setRegenerating(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="h-[70vh] animate-pulse rounded-3xl bg-[#12121c]" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-lg font-bold text-white">{error || "Chat not found"}</p>
        <Link to="/" className="mt-3 inline-block text-sm text-violet-400 hover:underline">
          ← Back to Discover
        </Link>
      </div>
    );
  }

  const isStory = session.mode === "story_playthrough";
  const charName = isStory ? session.story?.title || session.title : session.character?.name || "Character";
  const defaultAvatar =
    session.character?.avatar_url ||
    `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(charName)}&backgroundColor=1e1b4b`;
  const castByRole = new Map(session.active_cast.map((c) => [c.role_id, c]));
  const castByName = new Map(session.active_cast.map((c) => [c.active_name.toLowerCase(), c]));
  const hasUserMessages = session.messages.some((m) => m.sender_type === "user");

  const resolveMessageActor = (msg: ChatMessage) => {
    if (!isStory) return { avatar: defaultAvatar, roleBadge: undefined };
    const member =
      (msg.role_id ? castByRole.get(msg.role_id) : undefined) ||
      castByName.get(msg.speaker_name.toLowerCase());
    if (member) {
      return {
        avatar: member.avatar_url,
        roleBadge: member.role_name,
      };
    }
    return {
      avatar: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(msg.speaker_name)}&backgroundColor=1e1b4b`,
      roleBadge: undefined,
    };
  };

  return (
    <div className="mx-auto flex h-[calc(100vh-4rem)] max-w-5xl flex-col px-2 py-3 sm:px-6 sm:py-4">
      {/* Chat Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-3xl border border-white/10 bg-[#12121c] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3">
          <Link
            to={
              isStory && session.story_id
                ? `/stories/${session.story_id}`
                : session.character_id
                  ? `/characters/${session.character_id}`
                  : "/"
            }
            className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          {!isStory && (
            <img
              src={defaultAvatar}
              alt={charName}
              className="h-10 w-10 rounded-xl border border-white/10 bg-zinc-900 object-cover"
            />
          )}
          <div>
            <h1 className="text-sm font-bold text-white sm:text-base">{charName}</h1>
            <p className="line-clamp-1 text-xs text-zinc-400">
              {isStory
                ? `${session.story?.genre?.toUpperCase() || "STORY"} • ${session.active_cast.length} cast roles`
                : session.character?.tagline || "Interactive roleplay session"}
            </p>
          </div>
        </div>

        {/* Live Narrative Mode & Persona Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-white/10 bg-[#0b0b12] p-1">
            {MODE_OPTIONS.map((m) => (
              <button
                key={m.id}
                type="button"
                title={m.hint}
                onClick={() => handleModeChange(m.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  session.narrative_mode === m.id
                    ? "bg-violet-600 text-white"
                    : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {personas.length > 0 && (
            <select
              value={session.user_persona_id || ""}
              onChange={(e) => handlePersonaChange(e.target.value)}
              title="Active User Persona"
              className="rounded-xl border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-zinc-200 outline-none"
            >
              <option value="">As {user?.display_name}</option>
              {personas.map((p) => (
                <option key={p.id} value={p.id}>
                  As {p.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Provider Info Strip when in Demo Mode */}
      {(providerUsed === "demo" || session.active_provider === "demo") && (
        <div className="border-x border-white/10 bg-amber-500/[0.08] px-4 py-1.5 text-center text-[11px] text-amber-200/90">
          Running in <strong>Demo Engine</strong> (free offline preview). Add a free{" "}
          <code className="rounded bg-black/30 px-1">GEMINI_API_KEY</code> or{" "}
          <code className="rounded bg-black/30 px-1">GROQ_API_KEY</code> in{" "}
          <code className="rounded bg-black/30 px-1">backend/.env</code> for live AI responses.
        </div>
      )}

      {/* Active Cast Bar for Story Playthroughs */}
      {isStory && session.active_cast.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto border-x border-b border-white/10 bg-[#101019] px-4 py-2">
          {session.active_cast.map((c) => (
            <div
              key={c.role_id}
              className={`flex shrink-0 items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] ${
                c.is_recast
                  ? "border-amber-400/30 bg-amber-400/10 text-amber-100"
                  : c.is_user_role
                    ? "border-violet-400/40 bg-violet-500/15 text-violet-100"
                    : "border-white/10 bg-white/5 text-zinc-300"
              }`}
            >
              <img
                src={c.avatar_url}
                alt={c.active_name}
                className="h-5 w-5 rounded-full object-cover"
              />
              <span className="font-semibold">{c.active_name}</span>
              <span className="opacity-70">• {c.role_name}</span>
            </div>
          ))}
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 space-y-4 overflow-y-auto border-x border-white/10 bg-[#0c0c14] px-4 py-5 sm:px-6">
        {session.messages.map((msg) => {
          const actor = resolveMessageActor(msg);
          return (
            <ChatBubble
              key={msg.id}
              message={msg}
              characterAvatar={actor.avatar}
              roleBadge={actor.roleBadge}
            />
          );
        })}

        {sending && (
          <div className="flex items-center gap-3" aria-label="Typing">
            {!isStory && (
              <img
                src={defaultAvatar}
                alt={charName}
                className="h-9 w-9 shrink-0 rounded-xl border border-white/10 bg-zinc-900 object-cover"
              />
            )}
            <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-white/10 bg-[#151523] px-4 py-3.5">
              <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.3s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.15s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-400" />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="rounded-b-3xl border border-white/10 bg-[#12121c] p-3 sm:p-4"
      >
        {error && (
          <div className="mb-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          {session.narrative_mode !== "classic_rp" ? (
            <div className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0b0b12] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setUserInputType("speech")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                  userInputType === "speech"
                    ? "bg-violet-600 text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <MessageCircle className="h-3 w-3" />
                Speak Dialogue
              </button>
              <button
                type="button"
                onClick={() => setUserInputType("narration")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                  userInputType === "narration"
                    ? "bg-amber-500/25 text-amber-200"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Feather className="h-3 w-3" />
                Direct Plot / Action
              </button>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
              <Clapperboard className="h-3.5 w-3.5 text-amber-300" />
              Classic RP: wrap actions in *asterisks* and dialogue normally
            </span>
          )}

          {hasUserMessages && (
            <button
              type="button"
              onClick={handleRegenerate}
              disabled={regenerating || sending}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:bg-white/10 disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${regenerating ? "animate-spin" : ""}`} />
              Regenerate Reply
            </button>
          )}
        </div>

        <div className="flex items-end gap-2.5">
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
                ? `Write *actions* and dialogue to ${charName}... (Enter to send)`
                : userInputType === "narration"
                  ? `Direct the scene or plot action... (e.g., "A sudden knock rattles the heavy oak door.")`
                  : `Say something to ${charName}... (Enter to send, Shift+Enter for new line)`
            }
            className="max-h-36 flex-1 resize-none rounded-2xl border border-white/10 bg-[#0b0b12] px-4 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-violet-500"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-600 text-white shadow-lg shadow-violet-600/25 transition hover:bg-violet-500 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
