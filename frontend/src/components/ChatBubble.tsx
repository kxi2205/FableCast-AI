import { Feather } from "lucide-react";
import type { ChatMessage } from "../types";

interface ChatBubbleProps {
  message: ChatMessage;
  characterAvatar: string;
  userAvatar?: string;
  roleBadge?: string;
  colorIndex?: number;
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
}: ChatBubbleProps) {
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
      <div className="my-1.5 w-full sm:my-2">
        <div className="w-full rounded-xl border border-amber-300/25 bg-gradient-to-r from-amber-500/[0.08] via-[#151830]/95 to-violet-500/[0.08] px-3.5 py-2.5 shadow-md backdrop-blur-md sm:rounded-2xl sm:px-5 sm:py-3.5">
          <p className="font-editorial text-[14px] italic leading-relaxed text-zinc-100/95 sm:text-[15.5px]">
            {cleanContent}
          </p>
        </div>
      </div>
    );
  }

  // 2. User Message Bubble (name pill outside above bubble, matching characters)
  if (message.sender_type === "user") {
    const isUserNarration = message.message_type === "narration";
    return (
      <div className="flex items-start justify-end gap-2 sm:gap-3">
        <div className="flex max-w-[85%] flex-col items-end sm:max-w-[72%]">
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
          <div
            className={`rounded-2xl rounded-tr-sm px-3 py-2 text-[13px] leading-relaxed shadow-lg sm:px-4 sm:py-3 sm:text-sm ${
              isUserNarration
                ? "border border-amber-400/35 bg-amber-500/15 text-amber-50 backdrop-blur-md"
                : "bg-gradient-to-br from-violet-600 to-purple-600 text-white shadow-violet-900/35"
            }`}
          >
            <p
              className={`whitespace-pre-wrap ${
                isUserNarration ? "font-editorial italic text-[14px] sm:text-[15px]" : ""
              }`}
            >
              {message.message_type === "classic_rp"
                ? renderClassicMarkdown(message.content, true)
                : message.content}
            </p>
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
    <div className="flex items-start gap-2 sm:gap-3">
      <img
        src={characterAvatar}
        alt={message.speaker_name}
        className="mt-0.5 h-8 w-8 shrink-0 rounded-full border-2 border-violet-400/35 bg-zinc-900 object-cover shadow-md sm:h-10 sm:w-10"
      />
      <div className="max-w-[85%] sm:max-w-[76%]">
        <div className="mb-1 flex flex-wrap items-center gap-1.5 sm:mb-1.5 sm:gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold sm:gap-1.5 sm:px-3 sm:text-xs ${theme.pill}`}
          >
            {message.speaker_name}
            {roleBadge && <span className="opacity-75">({roleBadge})</span>}
          </span>
        </div>
        <div
          className={`rounded-2xl rounded-tl-sm border px-3 py-2 text-[13px] leading-relaxed text-zinc-100 shadow-lg backdrop-blur-md sm:px-4 sm:py-3 sm:text-sm ${theme.bubble}`}
        >
          {isClassic ? (
            <p className="whitespace-pre-wrap">{renderClassicMarkdown(message.content)}</p>
          ) : (
            <p className="whitespace-pre-wrap">&ldquo;{message.content}&rdquo;</p>
          )}
        </div>
      </div>
    </div>
  );
}
