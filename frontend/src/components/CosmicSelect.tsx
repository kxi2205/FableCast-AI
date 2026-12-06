import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface SelectOption {
  value: string;
  label: string;
}

interface CosmicSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  size?: "xs" | "sm" | "md";
  ariaLabel?: string;
}

interface MenuCoords {
  top: number;
  left: number;
  width: number;
  placement: "top" | "bottom";
}

export function CosmicSelect({
  value,
  onChange,
  options,
  placeholder = "Select...",
  className = "w-full",
  size = "md",
  ariaLabel,
}: CosmicSelectProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((o) => o.value === value);

  const computeCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estimatedHeight = Math.min(options.length * 38 + 16, 250);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const placement: "top" | "bottom" =
      spaceBelow < estimatedHeight && spaceAbove > spaceBelow ? "top" : "bottom";
    const width = Math.max(rect.width, 160);
    const clampedLeft = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const top = placement === "top" ? rect.top - 6 : rect.bottom + 6;
    setCoords({ top, left: clampedLeft, width, placement });
  }, [options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    computeCoords();
  }, [open, computeCoords]);

  useEffect(() => {
    if (!open) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIdx((prev) => (prev + 1) % Math.max(1, options.length));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIdx((prev) =>
          prev <= 0 ? Math.max(0, options.length - 1) : prev - 1
        );
      } else if (e.key === "Enter" && highlightedIdx >= 0 && highlightedIdx < options.length) {
        e.preventDefault();
        onChange(options[highlightedIdx].value);
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleResizeOrScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      setOpen(false);
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResizeOrScroll);
    window.addEventListener("scroll", handleResizeOrScroll, true);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResizeOrScroll);
      window.removeEventListener("scroll", handleResizeOrScroll, true);
    };
  }, [open, options, highlightedIdx, onChange]);

  const toggleOpen = () => {
    if (open) {
      setOpen(false);
    } else {
      computeCoords();
      const activeIdx = options.findIndex((o) => o.value === value);
      setHighlightedIdx(activeIdx >= 0 ? activeIdx : 0);
      setOpen(true);
    }
  };

  const sizeClasses =
    size === "xs"
      ? "px-2.5 py-1.5 text-xs"
      : size === "sm"
        ? "px-3 py-2 text-xs"
        : "px-3.5 py-2.5 text-sm";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        onClick={toggleOpen}
        className={`flex items-center justify-between gap-2 rounded-xl border bg-[#0c0e1e] text-left text-white outline-none transition ${sizeClasses} ${
          open
            ? "border-violet-400/75 ring-1 ring-violet-400/25"
            : "border-violet-400/25 hover:border-violet-400/50"
        } ${className}`}
      >
        <span className={`truncate ${selectedOption ? "text-zinc-100" : "text-zinc-400"}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-150 ${
            open ? "rotate-180 text-violet-300" : ""
          }`}
        />
      </button>

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.placement === "top" ? "translateY(-100%)" : undefined,
            }}
            className="z-[110] max-h-60 overflow-y-auto rounded-2xl border border-violet-400/35 bg-[#12152c]/98 p-1.5 shadow-2xl shadow-black/80 backdrop-blur-xl"
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlightedIdx;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIdx(idx)}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                    size === "md" ? "text-sm" : "text-xs"
                  } ${
                    isSelected
                      ? "bg-violet-500/25 font-semibold text-violet-100"
                      : isHighlighted
                        ? "bg-white/[0.07] text-white"
                        : "text-zinc-300 hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-violet-300" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
}
