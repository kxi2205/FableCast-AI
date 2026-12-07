import { Check, Crown, Flame, PlayCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RewardUnlockModal } from "../components/RewardUnlockModal";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import type { MonetizationConfig } from "../types";

const FREE_PERKS = [
  "Unlimited 1-on-1 Character Bot chatting forever (up to 20 retries per response)",
  "Create & publish Character Bots + CCv2 Import/Export",
  "Write & publish multi-chapter Stories with Hybrid Cast Detection",
  "Recast up to 2 roles in any story (or watch a 15s clip for 3+ roles)",
  "Long-term storyline continuity + 3 pinned canon memories per chat",
  "Import short stories & novels (.txt / .pdf / .epub)",
];

const PLUS_PERKS = [
  "100% Ad-Free across all public Stories & Published Playthroughs",
  "Flagship Storytelling AI Models (richer prose & deeper character nuance)",
  "Unlimited Full-Cast Recasting (swap every role simultaneously)",
  "Unlimited Pinned Canon Memories & deeper story context recall",
  "Unlimited Response Retries per turn & priority speed",
  "Pro Creator Badge & Featured Boost perks",
];

export function PricingPage() {
  const { user, refreshUser } = useAuth();
  const [cfg, setCfg] = useState<MonetizationConfig | null>(null);
  const [rewardOpen, setRewardOpen] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [note, setNote] = useState("");
  const [mobilePlanTab, setMobilePlanTab] = useState<"plus" | "free">("plus");

  useEffect(() => {
    api.getMonetizationConfig().then(setCfg).catch(() => {});
  }, []);

  const handleToggleDemoPlus = async () => {
    setToggling(true);
    setNote("");
    try {
      const res = await api.togglePlusDemo();
      await refreshUser();
      setNote(
        res.plan_tier === "plus"
          ? "Switched to Fablecast Plus (Demo Mode) — public ads are now hidden & full-cast recasting is unlocked!"
          : "Switched back to Free tier."
      );
    } finally {
      setToggling(false);
    }
  };

  const isPlus = user?.plan_tier === "plus";

  return (
    <div className="mx-auto w-full max-w-[1600px] px-3 py-3 sm:px-7 sm:py-7">
      <div className="text-center">
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-200 sm:gap-1.5 sm:px-3.5 sm:py-1 sm:text-xs">
          <Crown className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
          Chatting Is Always Free
        </span>
        <h1 className="mt-2 text-xl font-extrabold text-white sm:mt-3 sm:text-4xl">
          <span className="sm:hidden">Fablecast Plus</span>
          <span className="hidden sm:inline">Upgrade Your Storytelling Superpowers</span>
        </h1>
        <p className="mx-auto mt-1 max-w-2xl text-xs text-zinc-400 sm:mt-2 sm:text-sm">
          <span className="sm:hidden">
            Ad-free reading, flagship models &amp; full-cast recasting — or earn perks free with
            Reward Passes.
          </span>
          <span className="hidden sm:inline">
            We never paywall chatting with bots. Support Fablecast AI with{" "}
            <strong className="text-violet-200">Fablecast Plus</strong> for flagship models,
            full-cast recasting, and an ad-free reading experience — or unlock perks free with
            Reward Passes.
          </span>
        </p>
      </div>

      {/* Account Status Banner — 1 compact row on mobile */}
      {user && (
        <div className="cosmic-card mt-3 flex items-center justify-between gap-2 rounded-xl p-2.5 sm:mt-6 sm:rounded-2xl sm:p-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:gap-3 sm:text-xs">
            <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 font-bold uppercase text-violet-200 sm:px-3 sm:py-1">
              <span className="sm:hidden">{isPlus ? "Plus" : "Free"}</span>
              <span className="hidden sm:inline">
                Current Plan: {isPlus ? "Fablecast Plus" : "Free"}
              </span>
            </span>
            <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 font-bold text-amber-200 sm:px-3 sm:py-1">
              <span className="sm:hidden">{user.reward_credits || 0} Passes</span>
              <span className="hidden sm:inline">Reward Passes: {user.reward_credits || 0}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setRewardOpen(true)}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-400/20 sm:gap-1.5 sm:px-3.5 sm:py-2 sm:text-xs"
          >
            <PlayCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="sm:hidden">+1 Pass (15s)</span>
            <span className="hidden sm:inline">Earn +1 Free Reward Pass (15s)</span>
          </button>
        </div>
      )}

      {note && (
        <div className="mt-3 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-center text-xs text-emerald-200 sm:mt-4 sm:px-4 sm:py-2.5">
          {note}
        </div>
      )}

      {/* Mobile Plan Switcher (shows 1 compact plan card at a time; desktop shows both side-by-side) */}
      <div className="mt-3.5 grid grid-cols-2 gap-1 rounded-xl border border-violet-400/20 bg-[#121428] p-1 md:hidden">
        <button
          type="button"
          onClick={() => setMobilePlanTab("plus")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
            mobilePlanTab === "plus"
              ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow"
              : "text-zinc-400"
          }`}
        >
          <Crown className="h-3.5 w-3.5 text-amber-300" />
          Fablecast Plus
        </button>
        <button
          type="button"
          onClick={() => setMobilePlanTab("free")}
          className={`rounded-lg py-2 text-xs font-bold transition ${
            mobilePlanTab === "free" ? "bg-white/10 text-white" : "text-zinc-400"
          }`}
        >
          Free Forever
        </button>
      </div>

      {/* Plan Cards */}
      <div className="mt-3 grid grid-cols-1 gap-4 sm:mt-7 sm:gap-6 md:grid-cols-2">
        {/* Free Plan */}
        <div
          className={`${
            mobilePlanTab === "free" ? "flex" : "hidden md:flex"
          } cosmic-card flex-col justify-between rounded-2xl p-4 sm:rounded-3xl sm:p-7`}
        >
          <div>
            <h2 className="text-base font-extrabold text-white sm:text-xl">Free Forever</h2>
            <p className="mt-0.5 text-[11px] text-zinc-400 sm:mt-1 sm:text-xs">
              Supported by clean public-page ads &amp; optional creator boosts.
            </p>
            <p className="mt-3 text-2xl font-extrabold text-white sm:mt-5 sm:text-4xl">
              $0 <span className="text-xs font-medium text-zinc-400 sm:text-sm">/ forever</span>
            </p>
            <ul className="mt-3.5 space-y-2 text-xs text-zinc-300 sm:mt-6 sm:space-y-3 sm:text-sm">
              {FREE_PERKS.map((perk) => (
                <li key={perk} className="flex items-start gap-2 sm:gap-2.5">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-300 sm:h-4 sm:w-4" />
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
          </div>

          <Link
            to={user ? "/" : "/auth"}
            className="mt-5 block w-full rounded-xl border border-violet-400/30 bg-white/5 py-2.5 text-center text-xs font-bold text-zinc-100 hover:bg-white/10 sm:mt-8 sm:py-3 sm:text-sm"
          >
            {user ? "Keep Playing Free" : "Start Free Account"}
          </Link>
        </div>

        {/* Fablecast Plus */}
        <div
          className={`${
            mobilePlanTab === "plus" ? "flex" : "hidden md:flex"
          } relative flex-col justify-between overflow-hidden rounded-2xl border-2 border-violet-400/60 bg-gradient-to-b from-[#1c173d] via-[#151733] to-[#111328] p-4 shadow-[0_0_40px_rgba(139,92,246,0.25)] sm:rounded-3xl sm:p-7`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-1.5 text-base font-extrabold text-white sm:gap-2 sm:text-xl">
                <Crown className="h-4 w-4 text-amber-300 sm:h-5 sm:w-5" />
                Fablecast Plus
              </h2>
              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[9px] font-bold uppercase text-amber-200 sm:px-2.5 sm:text-[10px]">
                100% Ad-Free
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-violet-200/80 sm:mt-1 sm:text-xs">
              Built for power roleplayers, novel recasters &amp; prolific story authors.
            </p>
            <p className="mt-3 text-2xl font-extrabold text-white sm:mt-5 sm:text-4xl">
              {cfg?.plus_price_display || "$7.99 / mo"}{" "}
              <span className="text-xs font-medium text-violet-300 sm:text-sm">
                ({cfg?.plus_price_inr || "₹299 / mo"})
              </span>
            </p>
            <ul className="mt-3.5 space-y-2 text-xs text-zinc-100 sm:mt-6 sm:space-y-3 sm:text-sm">
              {PLUS_PERKS.map((perk) => (
                <li key={perk} className="flex items-start gap-2 sm:gap-2.5">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300 sm:h-4 sm:w-4" />
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-5 space-y-2 sm:mt-8">
            {cfg?.plus_checkout_url ? (
              <a
                href={cfg.plus_checkout_url}
                target="_blank"
                rel="noopener noreferrer"
                className="cosmic-glow-btn block w-full rounded-xl py-2.5 text-center text-xs font-bold text-white sm:py-3 sm:text-sm"
              >
                {isPlus ? "Manage Subscription" : "Upgrade to Fablecast Plus →"}
              </a>
            ) : user && cfg?.allow_demo_billing ? (
              <button
                type="button"
                disabled={toggling}
                onClick={handleToggleDemoPlus}
                className="cosmic-glow-btn w-full rounded-xl py-2.5 text-xs font-bold text-white disabled:opacity-60 sm:py-3 sm:text-sm"
              >
                {toggling
                  ? "Updating..."
                  : isPlus
                    ? "Switch Back to Free (Preview Mode)"
                    : "Preview Fablecast Plus Now (Demo Toggle)"}
              </button>
            ) : (
              <Link
                to="/auth"
                className="cosmic-glow-btn block w-full rounded-xl py-2.5 text-center text-xs font-bold text-white sm:py-3 sm:text-sm"
              >
                Sign In to Upgrade
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Creator Boost Callout */}
      <div className="cosmic-card mt-4 flex flex-col items-start justify-between gap-3 rounded-2xl p-3.5 sm:mt-8 sm:flex-row sm:items-center sm:gap-4 sm:rounded-3xl sm:p-6">
        <div className="flex items-start gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300 sm:h-11 sm:w-11 sm:rounded-2xl">
            <Flame className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div>
            <h3 className="text-xs font-extrabold text-white sm:text-base">
              Boost Bot or Story ({cfg?.boost_price_display || "$2 / 24h"})
            </h3>
            <p className="mt-0.5 text-[11px] text-zinc-400 sm:text-xs">
              Pin your public bot or story to the top of Discover with a{" "}
              <strong className="text-amber-200">Featured</strong> badge for 24 hours.
            </p>
          </div>
        </div>
        <Link
          to={user ? "/library" : "/auth"}
          className="w-full shrink-0 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2 text-center text-xs font-bold text-amber-200 hover:bg-amber-400/25 sm:w-auto sm:px-4 sm:py-2.5"
        >
          Boost from Library →
        </Link>
      </div>

      <RewardUnlockModal
        open={rewardOpen}
        onClose={() => setRewardOpen(false)}
        onUnlocked={() => setNote("Reward Pass added to your account!")}
      />
    </div>
  );
}
