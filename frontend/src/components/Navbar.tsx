import {
  ArrowRight,
  BookOpen,
  BookUp,
  Clapperboard,
  Compass,
  Feather,
  LogOut,
  MessageSquare,
  ScrollText,
  Search,
  Sparkles,
  User as UserIcon,
  UserPlus,
  Users,
} from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { BRAND } from "../config/brand";
import { useAuth } from "../context/AuthContext";

export function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [globalSearch, setGlobalSearch] = useState("");

  const isActive = (path: string) =>
    path === "/" ? location.pathname === "/" : location.pathname.startsWith(path);

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = globalSearch.trim();
    if (location.pathname.startsWith("/stories")) {
      navigate(q ? `/stories?q=${encodeURIComponent(q)}` : "/stories");
    } else if (location.pathname.startsWith("/playthroughs")) {
      navigate(q ? `/playthroughs?q=${encodeURIComponent(q)}` : "/playthroughs");
    } else {
      navigate(q ? `/?q=${encodeURIComponent(q)}` : "/");
    }
  };

  const railItems = [
    { to: "/", label: "Discover", icon: Compass, auth: false },
    { to: "/stories", label: "Stories", icon: Clapperboard, auth: false },
    { to: "/playthroughs", label: "Reads", icon: ScrollText, auth: false },
    { to: "/library", label: "Chats", icon: MessageSquare, auth: true },
    { to: "/studio/new", label: "Create Bot", icon: UserPlus, auth: true },
    { to: "/stories/new", label: "Write", icon: Feather, auth: true },
    { to: "/stories/import", label: "Import", icon: BookUp, auth: true },
    { to: "/personas", label: "Personas", icon: Users, auth: true },
  ];

  return (
    <>
      {/* Top Cosmic Glassmorphic Header */}
      <header className="sticky top-0 z-40 border-b border-violet-500/15 bg-[#0d1021]/85 backdrop-blur-xl">
        <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
          {/* Brand Mark */}
          <Link to="/" className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-purple-500 to-fuchsia-500 shadow-lg shadow-violet-500/35">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <div className="hidden leading-tight sm:block">
              <span className="text-base font-extrabold tracking-tight text-white">
                {BRAND.name}
              </span>
            </div>
          </Link>

          {/* Centered Glowing Pill Search Bar (inspired by mockup) */}
          <form onSubmit={handleGlobalSearch} className="flex-1 max-w-xl">
            <div className="relative flex items-center rounded-full border border-violet-400/25 bg-[#151830]/90 pl-4 pr-1.5 py-1 shadow-inner transition focus-within:border-violet-400/70 focus-within:shadow-[0_0_20px_rgba(139,92,246,0.25)]">
              <Search className="h-4 w-4 shrink-0 text-violet-300/70" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Type any scenario, world, character, or story..."
                className="w-full bg-transparent px-3 py-1 text-sm text-zinc-100 placeholder-zinc-400/80 outline-none"
              />
              <button
                type="submit"
                aria-label="Search"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-md shadow-violet-500/40 transition hover:brightness-110"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>

          {/* Right User / Auth Controls */}
          <div className="flex shrink-0 items-center gap-2.5">
            {user ? (
              <>
                <Link
                  to="/library"
                  className="flex items-center gap-2 rounded-full border border-violet-400/25 bg-[#161933] py-1 pl-1.5 pr-3 text-xs font-semibold text-zinc-100 transition hover:border-violet-400/55"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white">
                    <UserIcon className="h-3.5 w-3.5" />
                  </span>
                  <span className="hidden max-w-[100px] truncate md:inline">
                    {user.display_name}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate("/");
                  }}
                  title="Sign out"
                  className="rounded-full border border-white/10 bg-[#151830] p-2 text-zinc-400 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <Link
                to="/auth"
                className="cosmic-glow-btn rounded-full px-4 py-2 text-xs font-bold text-white transition"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Left Fixed Icon Rail (Desktop — inspired directly by mockup) */}
      <aside className="fixed bottom-0 left-0 top-16 z-30 hidden w-[78px] flex-col items-center justify-between border-r border-violet-500/15 bg-[#0e1124]/90 py-4 backdrop-blur-xl md:flex">
        <nav className="flex w-full flex-col items-center gap-1.5 px-2">
          {railItems.map((item) => {
            const Icon = item.icon;
            const target = item.auth && !user ? "/auth" : item.to;
            const active = isActive(item.to);
            return (
              <Link
                key={item.to}
                to={target}
                className={`group flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-[10px] font-semibold transition ${
                  active
                    ? "bg-gradient-to-b from-violet-500/30 to-fuchsia-500/20 text-white ring-1 ring-violet-400/45 shadow-[0_0_16px_rgba(139,92,246,0.28)]"
                    : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${
                    active ? "text-violet-200" : "text-zinc-400 group-hover:text-violet-300"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <Link
          to="/library"
          title="My Library"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-400/20 bg-white/5 text-zinc-400 hover:border-violet-400/50 hover:text-white"
        >
          <BookOpen className="h-4 w-4" />
        </Link>
      </aside>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t border-violet-500/20 bg-[#0d1021]/95 py-2 backdrop-blur-xl md:hidden">
        {railItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const target = item.auth && !user ? "/auth" : item.to;
          const active = isActive(item.to);
          return (
            <Link
              key={item.to}
              to={target}
              className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${
                active ? "text-violet-300" : "text-zinc-400"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
