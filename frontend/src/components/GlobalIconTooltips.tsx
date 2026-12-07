import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

interface TooltipState {
  text: string;
  x: number;
  y: number;
  placeBelow: boolean;
}

const IGNORED_LABELS = new Set(["Info", "Typing"]);

function findTooltipTarget(start: EventTarget | null): { el: HTMLElement; text: string } | null {
  let node = start instanceof HTMLElement ? start : null;
  while (node && node !== document.body) {
    // Skip inputs/selects/textareas and InfoTooltip triggers (they render their own rich card)
    if (
      node.tagName === "INPUT" ||
      node.tagName === "TEXTAREA" ||
      node.tagName === "SELECT" ||
      node.hasAttribute("data-no-tooltip")
    ) {
      return null;
    }

    const explicit = node.getAttribute("data-tooltip") || node.getAttribute("title");
    if (explicit && explicit.trim()) {
      return { el: node, text: explicit.trim() };
    }

    if (node.tagName === "BUTTON" || node.tagName === "A") {
      const aria = node.getAttribute("aria-label");
      if (aria && aria.trim() && !IGNORED_LABELS.has(aria.trim())) {
        return { el: node, text: aria.trim() };
      }
    }

    node = node.parentElement;
  }
  return null;
}

/**
 * Global instant dark-pill tooltips for every icon button, badge, and link across the platform.
 * Works immediately on hover (mouse/pointer), keyboard focus, and touch press—viewport-clamped so
 * tooltips never clip off narrow mobile screens.
 */
export function GlobalIconTooltips() {
  const [tip, setTip] = useState<TooltipState | null>(null);

  useEffect(() => {
    let activeEl: HTMLElement | null = null;
    let hideTimer: number | null = null;

    const clearTimer = () => {
      if (hideTimer !== null) {
        window.clearTimeout(hideTimer);
        hideTimer = null;
      }
    };

    const showFor = (el: HTMLElement, text: string, autoHideMs?: number) => {
      clearTimer();
      // Suppress slow native browser tooltip by moving `title` into `data-tooltip` once
      const rawTitle = el.getAttribute("title");
      if (rawTitle) {
        el.setAttribute("data-tooltip", rawTitle);
        el.removeAttribute("title");
      }

      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const placeBelow = rect.top < 46;
      const centerX = rect.left + rect.width / 2;
      // Keep inside viewport on 360px-390px mobile screens
      const margin = 12;
      const estimatedHalfWidth = Math.min(110, Math.max(36, text.length * 3.6 + 14));
      const clampedX = Math.max(
        margin + estimatedHalfWidth,
        Math.min(window.innerWidth - margin - estimatedHalfWidth, centerX)
      );

      activeEl = el;
      setTip({
        text,
        x: clampedX,
        y: placeBelow ? rect.bottom + 8 : rect.top - 8,
        placeBelow,
      });

      if (autoHideMs) {
        hideTimer = window.setTimeout(() => {
          activeEl = null;
          setTip(null);
        }, autoHideMs);
      }
    };

    const hide = () => {
      clearTimer();
      activeEl = null;
      setTip(null);
    };

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const hit = findTooltipTarget(e.target);
      if (!hit) {
        if (activeEl) hide();
        return;
      }
      if (hit.el === activeEl) return;
      showFor(hit.el, hit.text);
    };

    const onPointerOut = (e: PointerEvent) => {
      if (!activeEl) return;
      const related = e.relatedTarget as Node | null;
      if (related && activeEl.contains(related)) return;
      hide();
    };

    const onFocusIn = (e: FocusEvent) => {
      const hit = findTooltipTarget(e.target);
      if (hit) showFor(hit.el, hit.text, 2200);
    };

    const onTouchStart = (e: TouchEvent) => {
      const hit = findTooltipTarget(e.target);
      if (hit) {
        showFor(hit.el, hit.text, 1600);
      } else {
        hide();
      }
    };

    const onClickOrScroll = () => {
      if (activeEl) hide();
    };

    document.addEventListener("pointerover", onPointerOver, true);
    document.addEventListener("pointerout", onPointerOut, true);
    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
    window.addEventListener("scroll", onClickOrScroll, true);
    window.addEventListener("resize", onClickOrScroll);

    return () => {
      clearTimer();
      document.removeEventListener("pointerover", onPointerOver, true);
      document.removeEventListener("pointerout", onPointerOut, true);
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("touchstart", onTouchStart, true);
      window.removeEventListener("scroll", onClickOrScroll, true);
      window.removeEventListener("resize", onClickOrScroll);
    };
  }, []);

  if (!tip) return null;

  return createPortal(
    <div
      role="tooltip"
      style={{
        position: "fixed",
        left: `${tip.x}px`,
        top: `${tip.y}px`,
        transform: tip.placeBelow ? "translate(-50%, 0)" : "translate(-50%, -100%)",
      }}
      className="pointer-events-none z-[120] max-w-[230px] truncate rounded-lg border border-violet-400/45 bg-[#12142b]/95 px-2.5 py-1 text-[11px] font-semibold text-violet-50 shadow-xl shadow-black/70 backdrop-blur-md"
    >
      {tip.text}
    </div>,
    document.body
  );
}
