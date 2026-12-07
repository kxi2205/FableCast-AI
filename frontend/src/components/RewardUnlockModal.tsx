import { CheckCircle2, Clapperboard, Crown, PlayCircle, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";

interface RewardUnlockModalProps {
  open: boolean;
  title?: string;
  reason?: string;
  onClose: () => void;
  onUnlocked: () => void;
}

export function RewardUnlockModal({
  open,
  title = "Unlock Full-Cast Recasting",
  reason,
  onClose,
  onUnlocked,
}: RewardUnlockModalProps) {
  const { refreshUser } = useAuth();
  const [watching, setWatching] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(15);
  const [claiming, setClaiming] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) {
      setWatching(false);
      setSecondsLeft(15);
      setDone(false);
      setError("");
    }
  }, [open]);

  useEffect(() => {
    if (!watching || secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [watching, secondsLeft]);

  useEffect(() => {
    if (watching && secondsLeft === 0 && !claiming && !done) {
      setClaiming(true);
      api
        .claimRewardUnlock()
        .then(async () => {
          await refreshUser();
          setDone(true);
        })
        .catch((err) => setError(err instanceof Error ? err.message : "Could not claim pass."))
        .finally(() => setClaiming(false));
    }
  }, [watching, secondsLeft, claiming, done, refreshUser]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="cosmic-card w-full max-w-md rounded-2xl p-4 sm:rounded-3xl sm:p-6">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Clapperboard className="h-5 w-5 text-amber-300" />
            <h2 className="text-sm font-extrabold text-white sm:text-base">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            className="rounded-lg p-1 text-zinc-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-zinc-300">
          {reason ||
            "Chatting is always 100% free and you can recast up to 2 roles on the Free plan. To recast 3+ roles at once, pick whichever option you prefer:"}
        </p>

        {!watching ? (
          <div className="mt-5 space-y-3">
            {/* Option 1: Opt-In Free 15s Rewarded Ad */}
            <button
              type="button"
              onClick={() => {
                setSecondsLeft(15);
                setWatching(true);
              }}
              className="flex w-full items-center gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-left transition hover:bg-amber-400/20"
            >
              <PlayCircle className="h-8 w-8 shrink-0 text-amber-300" />
              <div>
                <p className="text-sm font-extrabold text-white">
                  Watch 15s Sponsor Clip → Unlock Free
                </p>
                <p className="text-[11px] text-amber-100/80">
                  Earns +1 Reward Pass immediately. Zero credit card needed.
                </p>
              </div>
            </button>

            {/* Option 2: Upgrade to Fablecast Plus */}
            <Link
              to="/plus"
              onClick={onClose}
              className="cosmic-glow-btn flex w-full items-center gap-3 rounded-2xl p-4 text-left text-white"
            >
              <Crown className="h-8 w-8 shrink-0 text-amber-200" />
              <div>
                <p className="text-sm font-extrabold">Upgrade to Fablecast Plus</p>
                <p className="text-[11px] text-violet-100/85">
                  Unlimited full-cast recasting, flagship AI models &amp; 100% Ad-Free.
                </p>
              </div>
            </Link>
          </div>
        ) : done ? (
          <div className="mt-5 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-5 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-300" />
            <p className="mt-2 text-sm font-extrabold text-white">Reward Pass Unlocked!</p>
            <p className="mt-1 text-xs text-zinc-300">
              You earned +1 Reward Pass — ready to launch your full-cast story.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onUnlocked();
              }}
              className="cosmic-glow-btn mt-4 w-full rounded-xl py-2.5 text-xs font-bold text-white"
            >
              Continue &amp; Launch Story →
            </button>
          </div>
        ) : (
          <div className="mt-5 rounded-2xl border border-violet-400/30 bg-[#0b0d1a] p-5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-widest text-violet-300">
              Sponsor Preview • Keeps Fablecast AI Free
            </p>
            <p className="mt-3 text-3xl font-extrabold text-white">{secondsLeft}s</p>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-gradient-to-r from-violet-500 to-amber-400 transition-all duration-1000"
                style={{ width: `${((15 - secondsLeft) / 15) * 100}%` }}
              />
            </div>
            <p className="mt-3 text-[11px] text-zinc-400">
              {claiming ? "Crediting your Reward Pass..." : "Unlocking your free Reward Pass..."}
            </p>
          </div>
        )}

        {error && <p className="mt-3 text-xs text-rose-300">{error}</p>}
      </div>
    </div>
  );
}
