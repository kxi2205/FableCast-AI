import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Feather,
  MinusCircle,
  MoreHorizontal,
  Pencil,
  Pin,
  RotateCcw,
  SquarePen,
  X,
} from "lucide-react";
import type { ChatMessage } from "../types";

export interface ChatBubbleActions {
  onEdit: (message: ChatMessage, newContent: string) => Promise<void> | void;
  onDelete: (message: ChatMessage) => Promise<void> | void;
  onRewind: (message: ChatMessage) => Promise<void> | void;
  onBranch: (message: ChatMessage) => Promise<void> | void;
  onPin: (message: ChatMessage) => Promise<void> | void;
}

interface ChatBubbleProps {
  message: ChatMessage;
  characterAvatar: string;
  userAvatar?: string;
  roleBadge?: string;
  colorIndex?: number;
  actions?: ChatBubbleActions;
  canRewind?: boolean;
}

const SPEAKER_THEMES = [
  {
    pill: "bg-violet-500/25 border-violet-400/45 text-violet-100",
    bubble: "border-violet-400/35 bg-[#181b34]/90",
  },
  {
    pill: "bg-emerald-500/20 border-emerald-400/45 text-emerald-100",
    bubble: "border-emerald-400/25 bg-[#151b30]/90",
  },
  {
    pill: "bg-sky-500/20 border-sky-400/45 text-sky-100",
    bubble: "border-sky-400/25 bg-[#151a32]/90",
  },
  {
    pill: "bg-fuchsia-500/20 border-fuchsia-400/45 text-fuchsia-100",
    bubble: "border-fuchsia-400/30 bg-[#1c1634]/90",
  },
];

function renderClassicMarkdown(text: string, isUser = false) {
  const actionClass = isUser
    ? "font-editorial italic text-violet-100/85"
    : "font-editorial italic text-violet-200/85";

  // 1. If asterisks are present, italicize *actions* and keep dialogue crisp
  if (/\*[^*]+\*/.test(text)) {
    const parts = text.split(/(\*[^*]+\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
        return (
          <em key={idx} className={actionClass}>
            {part.slice(1, -1)}
          </em>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  }

  // 2. Novel style without asterisks: "spoken dialogue" alongside unquoted action prose
  const quotePattern = /("[^"]+"|\u201c[^\u201d]+\u201d)/g;
  if (quotePattern.test(text)) {
    const parts = text.split(quotePattern);
    const hasUnquotedProse = parts.some(
      (p) => p.trim().length > 0 && !/^("[^"]+"|\u201c[^\u201d]+\u201d)$/.test(p)
    );
    if (hasUnquotedProse) {
      return parts.map((part, idx) => {
        if (!part) return null;
        if (/^("[^"]+"|\u201c[^\u201d]+\u201d)$/.test(part)) {
          return (
            <span key={idx} className="font-normal not-italic">
              {part}
            </span>
          );
        }
        return (
          <em key={idx} className={actionClass}>
            {part}
          </em>
        );
      });
    }
  }

  return text;
}

export function ChatBubble({
  message,
  characterAvatar,
  userAvatar,
  roleBadge,
  colorIndex = 0,
  actions,
  canRewind = true,
}: ChatBubbleProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(message.content);
  }, [message.content]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        setMenuOpen(false);
      }, 700);
    } catch {
      setMenuOpen(false);
    }
  };

  const runAction = async (fn: () => Promise<void> | void) => {
    setMenuOpen(false);
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!actions || !draft.trim()) return;
    setBusy(true);
    try {
      await actions.onEdit(message, draft.trim());
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  const renderMenu = (align: "left" | "right") => {
    if (!actions || editing) return null;
    return (
      <div ref={menuRef} className="relative shrink-0 self-start">
        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          disabled={busy}
          title="Message options"
          aria-label="Message options"
          className={`flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/10 hover:text-white ${
            menuOpen
              ? "bg-white/10 text-white opacity-100"
              : "opacity-65 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
          }`}
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>

        {menuOpen && (
          <div
            className={`absolute top-8 z-40 w-52 rounded-2xl border border-violet-400/20 bg-[#171a30]/95 p-1.5 text-[13px] font-medium text-zinc-100 shadow-2xl shadow-black/70 backdrop-blur-xl ${
              align === "right" ? "right-0" : "left-0"
            }`}
          >
            <button
              type="button"
              onClick={handleCopy}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-white/10"
            >
              <span>{copied ? "Copied!" : "Copy"}</span>
              {copied ? (
                <Check className="h-4 w-4 text-emerald-400" />
              ) : (
                <Copy className="h-4 w-4 text-zinc-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => runAction(() => actions.onDelete(message))}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-rose-500/15 hover:text-rose-200"
            >
              <span>Remove message</span>
              <MinusCircle className="h-4 w-4 text-zinc-400" />
            </button>

            <button
              type="button"
              onClick={() => runAction(() => actions.onBranch(message))}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-white/10"
            >
              <span>New chat from here</span>
              <SquarePen className="h-4 w-4 text-zinc-400" />
            </button>

            {canRewind && (
              <button
                type="button"
                onClick={() => runAction(() => actions.onRewind(message))}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-amber-500/15 hover:text-amber-200"
              >
                <span>Rewind to here</span>
                <RotateCcw className="h-4 w-4 text-zinc-400" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setDraft(message.content);
                setEditing(true);
              }}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-white/10"
            >
              <span>Edit message</span>
              <Pencil className="h-4 w-4 text-zinc-400" />
            </button>

            <button
              type="button"
              onClick={() => runAction(() => actions.onPin(message))}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-violet-500/20 hover:text-violet-200"
            >
              <span>Pin message</span>
              <Pin className="h-4 w-4 text-zinc-400" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderInlineEditor = (isUserStyle = false) => (
    <div className="space-y-2">
      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={Math.min(10, Math.max(3, draft.split("\n").length + 1))}
        autoFocus
        className={`w-full min-w-[220px] resize-y rounded-xl border px-3 py-2 text-[13px] leading-relaxed outline-none sm:min-w-[320px] sm:text-sm ${
          isUserStyle
            ? "border-white/30 bg-black/25 text-white placeholder:text-white/60 focus:border-white/60"
            : "border-violet-400/35 bg-[#0e1124] text-zinc-100 focus:border-violet-400"
        }`}
      />
      <div className="flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={() => {
            setEditing(false);
            setDraft(message.content);
          }}
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/25 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:bg-black/40"
        >
          <X className="h-3.5 w-3.5" /> Cancel
        </button>
        <button
          type="button"
          onClick={handleSaveEdit}
          disabled={busy || !draft.trim()}
          className="inline-flex items-center gap-1 rounded-lg bg-violet-500 px-3 py-1 text-xs font-bold text-white hover:bg-violet-400 disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" /> {busy ? "Saving..." : "Save"}
        </button>
      </div>
    </div>
  );

  // 1. Narrator / Scene Continuation Box (full-width editorial card, no meta label)
  if (
    message.sender_type === "narrator" ||
    (message.sender_type !== "user" && message.message_type === "narration")
  ) {
    const cleanContent = message.content.replace(
      /^\s*\[?(?:Scene Action|Plot & Scene Action|Narration)\]?\s*:\s*/i,
      ""
    );
    return (
      <div className="group my-1.5 w-full sm:my-2">
        <div className="flex w-full items-start justify-between gap-2 rounded-xl border border-amber-300/25 bg-gradient-to-r from-amber-500/[0.08] via-[#151830]/95 to-violet-500/[0.08] px-3.5 py-2.5 shadow-md backdrop-blur-md sm:rounded-2xl sm:px-5 sm:py-3.5">
          <div className="min-w-0 flex-1">
            {editing ? (
              renderInlineEditor(false)
            ) : (
              <p className="font-editorial text-[14px] italic leading-relaxed text-zinc-100/95 sm:text-[15.5px]">
                {cleanContent}
              </p>
            )}
          </div>
          {renderMenu("right")}
        </div>
      </div>
    );
  }

  // 2. User Message Bubble (name pill outside above bubble, matching characters)
  if (message.sender_type === "user") {
    const isUserNarration = message.message_type === "narration";
    return (
      <div className="group flex items-start justify-end gap-2 sm:gap-3">
        <div className="flex max-w-[85%] flex-col items-end sm:max-w-[74%]">
          <div className="mb-1 flex flex-wrap items-center justify-end gap-1.5 sm:mb-1.5 sm:gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold sm:gap-1.5 sm:px-3 sm:text-xs ${
                isUserNarration
                  ? "border-amber-400/45 bg-amber-500/20 text-amber-100"
                  : "border-violet-400/45 bg-violet-500/25 text-violet-100"
              }`}
            >
              {isUserNarration && <Feather className="h-2.5 w-2.5 text-amber-300 sm:h-3 sm:w-3" />}
              {message.speaker_name}
              {roleBadge && !isUserNarration && (
                <span className="opacity-75">({roleBadge})</span>
              )}
              {isUserNarration && <span className="opacity-80">• Plot Direction</span>}
            </span>
          </div>
          <div className="flex items-start gap-1.5">
            {renderMenu("left")}
            <div
              className={`rounded-2xl rounded-tr-sm px-3 py-2 text-[13px] leading-relaxed shadow-lg sm:px-4 sm:py-3 sm:text-sm ${
                isUserNarration
                  ? "border border-amber-400/35 bg-amber-500/15 text-amber-50 backdrop-blur-md"
                  : "bg-gradient-to-br from-violet-600 to-purple-600 text-white shadow-violet-900/35"
              }`}
            >
              {editing ? (
                renderInlineEditor(true)
              ) : (
                <p
                  className={`whitespace-pre-wrap ${
                    isUserNarration ? "font-editorial italic text-[14px] sm:text-[15px]" : ""
                  }`}
                >
                  {message.message_type === "classic_rp"
                    ? renderClassicMarkdown(message.content, true)
                    : message.content}
                </p>
              )}
            </div>
          </div>
        </div>
        {userAvatar && (
          <img
            src={userAvatar}
            alt={message.speaker_name}
            className="mt-0.5 h-8 w-8 shrink-0 rounded-full border-2 border-violet-400/45 bg-zinc-900 object-cover shadow-md sm:h-10 sm:w-10"
          />
        )}
      </div>
    );
  }

  // 3. Character Speech Bubble
  const isClassic = message.message_type === "classic_rp";
  const theme = SPEAKER_THEMES[Math.abs(colorIndex) % SPEAKER_THEMES.length];

  return (
    <div className="group flex items-start gap-2 sm:gap-3">
      <img
        src={characterAvatar}
        alt={message.speaker_name}
        className="mt-0.5 h-8 w-8 shrink-0 rounded-full border-2 border-violet-400/35 bg-zinc-900 object-cover shadow-md sm:h-10 sm:w-10"
      />
      <div className="max-w-[85%] sm:max-w-[78%]">
        <div className="mb-1 flex flex-wrap items-center gap-1.5 sm:mb-1.5 sm:gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold sm:gap-1.5 sm:px-3 sm:text-xs ${theme.pill}`}
          >
            {message.speaker_name}
            {roleBadge && <span className="opacity-75">({roleBadge})</span>}
          </span>
        </div>
        <div className="flex items-start gap-1.5">
          <div
            className={`rounded-2xl rounded-tl-sm border px-3 py-2 text-[13px] leading-relaxed text-zinc-100 shadow-lg backdrop-blur-md sm:px-4 sm:py-3 sm:text-sm ${theme.bubble}`}
          >
            {editing ? (
              renderInlineEditor(false)
            ) : isClassic ? (
              <p className="whitespace-pre-wrap">{renderClassicMarkdown(message.content)}</p>
            ) : (
              <p className="whitespace-pre-wrap">&ldquo;{message.content}&rdquo;</p>
            )}
          </div>
          {renderMenu("right")}
        </div>
      </div>
    </div>
  );
}
