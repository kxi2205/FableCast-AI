import { Crown } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

interface AdSlotProps {
  slotId?: string;
  label?: string;
  className?: string;
}

/**
 * Non-intrusive Google AdSense reader slot.
 * - ONLY mounted on public reading pages (Stories / Playthroughs), NEVER inside private chats.
 * - Automatically hidden for Fablecast Plus subscribers (100% Ad-Free).
 */
export function AdSlot({ slotId = "auto", label = "Reader Sponsor", className = "" }: AdSlotProps) {
  const { user } = useAuth();
  const [clientId, setClientId] = useState<string>("");

  useEffect(() => {
    api
      .getMonetizationConfig()
      .then((cfg) => setClientId(cfg.adsense_client_id || ""))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!clientId || user?.plan_tier === "plus") return;
    // Inject Google AdSense script once when ADSENSE_CLIENT_ID is configured
    const existing = document.querySelector(`script[data-adsense="${clientId}"]`);
    if (!existing) {
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
      script.crossOrigin = "anonymous";
      script.dataset.adsense = clientId;
      document.head.appendChild(script);
    }
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // ignore adblocker or dev environment errors
    }
  }, [clientId, user?.plan_tier]);

  // 100% Ad-Free for Fablecast Plus subscribers
  if (user?.plan_tier === "plus") {
    return null;
  }

  if (clientId) {
    return (
      <div
        className={`rounded-2xl border border-violet-400/15 bg-[#0e1022]/80 p-3 text-center ${className}`}
      >
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
          Sponsored • Keeps Chat Free
        </p>
        <ins
          className="adsbygoogle block"
          style={{ display: "block" }}
          data-ad-client={clientId}
          data-ad-slot={slotId}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    );
  }

  // Subtle user-facing Plus promo before AdSense ID is configured
  return (
    <div
      className={`rounded-2xl border border-violet-400/20 bg-[#0e1022]/75 p-4 text-center ${className}`}
    >
      <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">{label}</p>
      <p className="mt-1 text-xs text-zinc-400">
        Chatting on Fablecast AI is always 100% free. Support the platform for flagship models &amp;
        full-cast recasting.
      </p>
      <Link
        to="/plus"
        className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 hover:underline"
      >
        <Crown className="h-3 w-3" />
        Explore Fablecast Plus
      </Link>
    </div>
  );
}
