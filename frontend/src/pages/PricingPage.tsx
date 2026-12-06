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
    <div className="mx-auto w-full max-w-[1600px] px-4 py-7 sm:px-7">
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/10 px-3.5 py-1 text-xs font-bold text-amber-200">
          <Crown className="h-3.5 w-3.5" />
          Chatting Is Always Free
        </span>
        <h1 className="mt-3 text-3xl font-extrabold text-white sm:text-4xl">
          Upgrade Your Storytelling Superpowers
        </h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-zinc-400">
          We never paywall chatting with bots. Support Fablecast AI with{" "}
          <strong className="text-violet-200">Fablecast Plus</strong> for flagship models, full-cast
          recasting, and an ad-free reading experience — or unlock perks free with Reward Passes.
        </p>
      </div>

      {/* Account Status Banner */}
      {user && (
        <div className="cosmic-card mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="rounded-full bg-violet-500/20 px-3 py-1 font-bold uppercase text-violet-200">
              Current Plan: {isPlus ? "Fablecast Plus" : "Free"}
            </span>
            <span className="rounded-full bg-amber-400/15 px-3 py-1 font-bold text-amber-200">
              Reward Passes: {user.reward_credits || 0}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setRewardOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3.5 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/20"
          >
            <PlayCircle className="h-4 w-4" />
            Earn +1 Free Reward Pass (15s)
          </button>
        </div>
      )}

      {note && (
        <div className="mt-4 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-2.5 text-center text-xs text-emerald-200">
          {note}
        </div>
      )}

      {/* Plan Cards */}
      <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Free Plan */}
        <div className="cosmic-card flex flex-col justify-between rounded-3xl p-7">
          <div>
            <h2 className="text-xl font-extrabold text-white">Free Forever</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Supported by clean public-page ads &amp; optional creator boosts.
            </p>
            <p className="mt-5 text-4xl font-extrabold text-white">
              $0 <span className="text-sm font-medium text-zinc-400">/ forever</span>
            </p>
            <ul className="mt-6 space-y-3 text-sm text-zinc-300">
              {FREE_PERKS.map((perk) => (
                <li key={perk} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
          </div>

          <Link
            to={user ? "/" : "/auth"}
            className="mt-8 block w-full rounded-xl border border-violet-400/30 bg-white/5 py-3 text-center text-sm font-bold text-zinc-100 hover:bg-white/10"
          >
            {user ? "Keep Playing Free" : "Start Free Account"}
          </Link>
        </div>

        {/* Fablecast Plus */}
        <div className="relative flex flex-col justify-between overflow-hidden rounded-3xl border-2 border-violet-400/60 bg-gradient-to-b from-[#1c173d] via-[#151733] to-[#111328] p-7 shadow-[0_0_40px_rgba(139,92,246,0.25)]">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-2 text-xl font-extrabold text-white">
                <Crown className="h-5 w-5 text-amber-300" />
                Fablecast Plus
              </h2>
              <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-200">
                100% Ad-Free
              </span>
            </div>
            <p className="mt-1 text-xs text-violet-200/80">
              Built for power roleplayers, novel recasters &amp; prolific story authors.
            </p>
            <p className="mt-5 text-4xl font-extrabold text-white">
              {cfg?.plus_price_display || "$7.99 / mo"}{" "}
              <span className="text-sm font-medium text-violet-300">
                ({cfg?.plus_price_inr || "₹299 / mo"})
              </span>
            </p>
            <ul className="mt-6 space-y-3 text-sm text-zinc-100">
              {PLUS_PERKS.map((perk) => (
                <li key={perk} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8 space-y-2">
            {cfg?.plus_checkout_url ? (
              <a
                href={cfg.plus_checkout_url}
                target="_blank"
                rel="noopener noreferrer"
                className="cosmic-glow-btn block w-full rounded-xl py-3 text-center text-sm font-bold text-white"
              >
                {isPlus ? "Manage Subscription" : "Upgrade to Fablecast Plus →"}
              </a>
            ) : user && cfg?.allow_demo_billing ? (
              <button
                type="button"
                disabled={toggling}
                onClick={handleToggleDemoPlus}
                className="cosmic-glow-btn w-full rounded-xl py-3 text-sm font-bold text-white disabled:opacity-60"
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
                className="cosmic-glow-btn block w-full rounded-xl py-3 text-center text-sm font-bold text-white"
              >
                Sign In to Upgrade
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Creator Boost Callout */}
      <div className="cosmic-card mt-8 flex flex-col items-start justify-between gap-4 rounded-3xl p-6 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
            <Flame className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-white">
              Boost Your Character Bot or Story ({cfg?.boost_price_display || "$2 / 24h"})
            </h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              Pin your public bot or story to the top of Discover with a glowing{" "}
              <strong className="text-amber-200">Featured</strong> badge for 24 hours — right from
              My Library.
            </p>
          </div>
        </div>
        <Link
          to={user ? "/library" : "/auth"}
          className="shrink-0 rounded-xl border border-amber-400/40 bg-amber-400/15 px-4 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-400/25"
        >
          Boost from My Library →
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
