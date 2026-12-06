import { Info } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface InfoTooltipProps {
  text: string;
  align?: "left" | "right";
}

interface TooltipCoords {
  top: number;
  left: number;
  placement: "top" | "bottom";
}

export function InfoTooltip({ text, align = "left" }: InfoTooltipProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const computeCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tooltipWidth = Math.min(288, window.innerWidth - 24);
    const preferredLeft = align === "right" ? rect.right - tooltipWidth : rect.left;
    const clampedLeft = Math.max(12, Math.min(preferredLeft, window.innerWidth - tooltipWidth - 12));
    // Flip below if too close to the top of the viewport (e.g. header buttons)
    const placement: "top" | "bottom" = rect.top < 150 ? "bottom" : "top";
    const top = placement === "top" ? rect.top - 8 : rect.bottom + 8;
    setCoords({ top, left: clampedLeft, placement });
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    computeCoords();
  }, [open, computeCoords]);

  const handleOpen = () => {
    computeCoords();
    setOpen(true);
  };

  return (
    <span
      className="relative inline-flex items-center align-middle"
      onMouseEnter={handleOpen}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label="Info"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (open) {
            setOpen(false);
          } else {
            handleOpen();
          }
        }}
        onBlur={() => setOpen(false)}
        className="ml-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full text-zinc-400 transition hover:bg-violet-500/20 hover:text-violet-200 focus:outline-none focus:ring-1 focus:ring-violet-400"
      >
        <Info className="h-3.5 w-3.5" />
      </button>

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: Math.min(288, window.innerWidth - 24),
              transform: coords.placement === "top" ? "translateY(-100%)" : undefined,
            }}
            className="pointer-events-none z-[100] rounded-xl border border-violet-400/35 bg-[#151832] px-3.5 py-2.5 text-[11px] font-normal normal-case tracking-normal leading-relaxed text-zinc-200 shadow-2xl shadow-black/80"
          >
            {text}
          </div>,
          document.body
        )}
    </span>
  );
}
