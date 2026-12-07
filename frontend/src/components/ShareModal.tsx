import { Check, Copy, Mail, MessageCircle, Send, Share2, X } from "lucide-react";
import { useState } from "react";

interface ShareModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  url: string;
  onClose: () => void;
}

export function ShareModal({ open, title, subtitle, url, onClose }: ShareModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const shareText = subtitle ? `${title} — ${subtitle}` : title;
  const encodedUrl = encodeURIComponent(url);
  const encodedText = encodeURIComponent(shareText);
  const encodedFull = encodeURIComponent(`${shareText}\n${url}`);

  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers / insecure contexts
      const input = document.createElement("input");
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title,
        text: shareText,
        url,
      });
    } catch {
      // User dismissed native share sheet
    }
  };

  const targets = [
    {
      name: "WhatsApp",
      href: `https://wa.me/?text=${encodedFull}`,
      bg: "border-emerald-400/30 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25",
      icon: MessageCircle,
    },
    {
      name: "X / Twitter",
      href: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
      bg: "border-zinc-400/25 bg-white/5 text-zinc-100 hover:bg-white/15",
      icon: Share2,
    },
    {
      name: "Telegram",
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
      bg: "border-sky-400/30 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25",
      icon: Send,
    },
    {
      name: "Reddit",
      href: `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedText}`,
      bg: "border-orange-400/30 bg-orange-500/15 text-orange-200 hover:bg-orange-500/25",
      icon: Share2,
    },
    {
      name: "Gmail",
      href: `https://mail.google.com/mail/?view=cm&fs=1&su=${encodedText}&body=${encodedFull}`,
      bg: "border-violet-400/30 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25",
      icon: Mail,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="cosmic-card w-full max-w-md rounded-2xl p-4 shadow-2xl sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-white">Share</h2>
            <p className="mt-0.5 truncate text-xs text-zinc-400">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="rounded-lg p-1 text-zinc-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Share to Apps Grid */}
        <div className="mt-4">
          <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Share via App
          </p>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
            {targets.map((t) => {
              const Icon = t.icon;
              return (
                <a
                  key={t.name}
                  href={t.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 py-3 text-center transition ${t.bg}`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="text-[11px] font-semibold leading-tight">{t.name}</span>
                </a>
              );
            })}
          </div>

          {canNativeShare && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-violet-400/30 bg-violet-500/15 py-2.5 text-xs font-bold text-violet-100 transition hover:bg-violet-500/25"
            >
              <Share2 className="h-3.5 w-3.5" />
              More Apps on This Device...
            </button>
          )}
        </div>

        {/* Copy Link Bar */}
        <div className="mt-5 border-t border-white/10 pt-4">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Or Copy Link
          </p>
          <div className="flex items-center gap-2 rounded-xl border border-violet-400/25 bg-[#0b0d1a] p-1.5 pl-3">
            <input
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              className="min-w-0 flex-1 bg-transparent text-xs text-zinc-300 outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                copied
                  ? "bg-emerald-500/20 text-emerald-200"
                  : "cosmic-glow-btn text-white"
              }`}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
