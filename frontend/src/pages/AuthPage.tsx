import { BookUp, Clapperboard, MessageSquare } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { BRAND } from "../config/brand";
import { useAuth } from "../context/AuthContext";

const HIGHLIGHTS = [
  {
    icon: MessageSquare,
    title: "Multi-Mode Roleplay Chat",
    desc: "Switch freely between Split Scene, User-Led Plot, and Classic RP with custom personas and storyline memory.",
  },
  {
    icon: Clapperboard,
    title: "Recast Any Character Into Stories",
    desc: "Write multi-chapter stories or drop any platform character bot into Male Lead, Female Lead, or Villain roles.",
  },
  {
    icon: BookUp,
    title: "Import Books & Publish Playthroughs",
    desc: "Upload novels (.txt, .pdf, .epub), play through scenes with your own cast, and share published reads with full credits.",
  },
];

export function AuthPage() {
  const { login, signup } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "signup") {
        await signup(username.trim(), email.trim(), password, displayName.trim() || username.trim());
      } else {
        await login(identifier.trim(), password);
      }
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-[1600px] items-start px-3 py-4 sm:items-center sm:px-7 sm:py-10">
      <div className="grid w-full grid-cols-1 items-center gap-4 sm:gap-8 lg:grid-cols-12">
        {/* Left Brand & Value Proposition Panel (compact header on mobile, full panel on desktop) */}
        <div className="space-y-4 sm:space-y-6 lg:col-span-7">
          <div className="flex items-center gap-3 sm:gap-3.5">
            <img
              src="/logo.jpg"
              alt={BRAND.name}
              className="h-11 w-11 rounded-xl border border-violet-400/45 object-cover shadow-lg shadow-violet-500/30 sm:h-14 sm:w-14 sm:rounded-2xl"
            />
            <div>
              <h1 className="text-xl font-extrabold text-white sm:text-3xl">{BRAND.name}</h1>
              <p className="text-xs text-violet-200/80 sm:text-sm">
                Interactive Characters, Recastable Stories &amp; Living Worlds
              </p>
            </div>
          </div>

          <p className="hidden max-w-xl text-sm leading-relaxed text-zinc-300 lg:block">
            Create expressive character bots, write or import novels, recast your favorite
            characters into any role, and share your best playthroughs with the community — 100%
            free to chat.
          </p>

          <div className="hidden grid-cols-1 gap-3.5 lg:grid">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="cosmic-card flex items-start gap-3.5 rounded-2xl p-4"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-white">{item.title}</h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Auth Form Card (immediately visible with zero scroll on mobile!) */}
        <div className="cosmic-card w-full rounded-2xl p-4 shadow-2xl sm:rounded-3xl sm:p-7 lg:col-span-5">
          <div>
            <h2 className="text-lg font-extrabold text-white sm:text-xl">
              {mode === "signup" ? "Create your account" : "Welcome back"}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              {mode === "signup"
                ? "Start chatting, creating bots, and recasting stories in seconds."
                : "Sign in to pick up right where your scenes left off."}
            </p>
          </div>

          <div className="mt-4 grid grid-cols-2 rounded-xl border border-violet-400/20 bg-[#0c0e1e] p-1 sm:mt-5">
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError("");
              }}
              className={`rounded-lg py-1.5 text-xs font-semibold transition sm:py-2 ${
                mode === "signup" ? "bg-violet-600 text-white" : "text-zinc-400 hover:text-white"
              }`}
            >
              Sign Up
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
              }}
              className={`rounded-lg py-1.5 text-xs font-semibold transition sm:py-2 ${
                mode === "login" ? "bg-violet-600 text-white" : "text-zinc-400 hover:text-white"
              }`}
            >
              Sign In
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3 sm:mt-5 sm:space-y-4">
            {mode === "signup" ? (
              <>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-1 sm:gap-4">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                      Username
                    </label>
                    <input
                      required
                      minLength={3}
                      maxLength={40}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="storyteller_01"
                      className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-xs text-white outline-none focus:border-violet-400 sm:px-3.5 sm:py-2.5 sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                      Display Name
                    </label>
                    <input
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Optional"
                      className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-xs text-white outline-none focus:border-violet-400 sm:px-3.5 sm:py-2.5 sm:text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                    Email
                  </label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-xs text-white outline-none focus:border-violet-400 sm:px-3.5 sm:py-2.5 sm:text-sm"
                  />
                </div>
              </>
            ) : (
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                  Username or Email
                </label>
                <input
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="storyteller_01 or you@example.com"
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-xs text-white outline-none focus:border-violet-400 sm:px-3.5 sm:py-2.5 sm:text-sm"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                Password
              </label>
              <input
                required
                minLength={6}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-xs text-white outline-none focus:border-violet-400 sm:px-3.5 sm:py-2.5 sm:text-sm"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200 sm:px-3.5 sm:py-2.5">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="cosmic-glow-btn w-full rounded-xl py-2.5 text-xs font-bold text-white transition disabled:opacity-60 sm:text-sm"
            >
              {submitting
                ? "Please wait..."
                : mode === "signup"
                  ? "Create Free Account"
                  : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
