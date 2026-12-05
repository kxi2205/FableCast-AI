import { Info } from "lucide-react";
import { useState } from "react";

interface InfoTooltipProps {
  text: string;
  align?: "left" | "right";
}

export function InfoTooltip({ text, align = "left" }: InfoTooltipProps) {
  const [open, setOpen] = useState(false);

  return (
    <span
      className="relative inline-flex items-center align-middle"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label="Field help"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onBlur={() => setOpen(false)}
        className="ml-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full text-zinc-400 transition hover:bg-violet-500/20 hover:text-violet-200 focus:outline-none focus:ring-1 focus:ring-violet-400"
      >
        <Info className="h-3.5 w-3.5" />
      </button>

      {open && (
        <span
          role="tooltip"
          className={`pointer-events-none absolute bottom-full z-50 mb-2 w-64 rounded-xl border border-violet-400/35 bg-[#151832] px-3.5 py-2.5 text-[11px] font-normal leading-relaxed text-zinc-200 shadow-2xl shadow-black/70 sm:w-72 ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {text}
        </span>
      )}
    </span>
  );
}
