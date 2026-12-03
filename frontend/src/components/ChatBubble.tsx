import { Clapperboard, Feather, MessageCircle } from "lucide-react";
import type { ChatMessage } from "../types";

interface ChatBubbleProps {
  message: ChatMessage;
  characterAvatar: string;
  roleBadge?: string;
}

function renderClassicMarkdown(text: string) {
  // Renders *actions* in soft amber italics while keeping spoken text crisp white
  const parts = text.split(/(\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="font-editorial text-amber-200/85">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function ChatBubble({ message, characterAvatar, roleBadge }: ChatBubbleProps) {
  // 1. Narrator / Plot & Action Continuation Bubble (centered literary scene card)
  if (message.sender_type === "narrator" || (message.sender_type !== "user" && message.message_type === "narration")) {
    return (
      <div className="my-2 flex justify-center">
        <div className="w-full max-w-2xl rounded-2xl border border-amber-400/20 bg-gradient-to-r from-amber-500/[0.06] via-[#14131e] to-violet-500/[0.05] px-5 py-3.5 shadow-sm">
          <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-300/85">
            <Clapperboard className="h-3 w-3" />
            Plot &amp; Scene Action
          </div>
          <p className="font-editorial text-[15px] italic leading-relaxed text-zinc-200/95">
            {message.content}
          </p>
        </div>
      </div>
    );
  }

  // 2. User Message Bubble (supports Dialogue vs. User-Directed Plot Action)
  if (message.sender_type === "user") {
    const isUserNarration = message.message_type === "narration";
    return (
      <div className="flex justify-end">
        <div
          className={`max-w-[82%] rounded-2xl px-4 py-3 sm:max-w-[72%] ${
            isUserNarration
              ? "border border-amber-400/30 bg-amber-500/10 text-amber-100"
              : "bg-violet-600 text-white shadow-lg shadow-violet-900/30"
          }`}
        >
          <div className="mb-1 flex items-center justify-end gap-1.5 text-[10px] font-semibold uppercase tracking-wider opacity-80">
            {isUserNarration ? (
              <>
                <Feather className="h-3 w-3 text-amber-300" />
                <span>{message.speaker_name} • Plot Direction</span>
              </>
            ) : (
              <span>{message.speaker_name}</span>
            )}
          </div>
          <p
            className={`whitespace-pre-wrap text-sm leading-relaxed ${
              isUserNarration ? "font-editorial italic text-[15px]" : ""
            }`}
          >
            {message.message_type === "classic_rp"
              ? renderClassicMarkdown(message.content)
              : message.content}
          </p>
        </div>
      </div>
    );
  }

  // 3. Character Speech Bubble (or Classic RP combined bubble)
  const isClassic = message.message_type === "classic_rp";
  return (
    <div className="flex items-start gap-3">
      <img
        src={characterAvatar}
        alt={message.speaker_name}
        className="mt-0.5 h-9 w-9 shrink-0 rounded-xl border border-white/10 bg-zinc-900 object-cover"
      />
      <div className="max-w-[82%] sm:max-w-[74%]">
        <div className="mb-1 flex items-center gap-2">
          <span className="text-xs font-bold text-zinc-200">{message.speaker_name}</span>
          {roleBadge && (
            <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
              {roleBadge}
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
            <MessageCircle className="h-2.5 w-2.5" />
            {isClassic ? "Roleplay" : "Dialogue"}
          </span>
        </div>
        <div className="rounded-2xl rounded-tl-sm border border-white/10 bg-[#151523] px-4 py-3 text-sm leading-relaxed text-zinc-100 shadow-md">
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
