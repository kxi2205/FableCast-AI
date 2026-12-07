import {
  ArrowRight,
  BookMarked,
  BookOpen,
  BookUp,
  Clapperboard,
  Compass,
  Crown,
  Feather,
  LogOut,
  Menu,
  Plus,
  ScrollText,
  Search,
  User as UserIcon,
  UserPlus,
  Users,
  X,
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [createSheetOpen, setCreateSheetOpen] = useState(false);

  const isActive = (path: string) => {
    if (path === "/") return location.pathname === "/";
    if (path === "/stories") {
      return (
        location.pathname === "/stories" ||
        (location.pathname.startsWith("/stories/") &&
          !location.pathname.startsWith("/stories/new") &&
          !location.pathname.startsWith("/stories/edit") &&
          !location.pathname.startsWith("/stories/import"))
      );
    }
    if (path === "/stories/new") {
      return (
        location.pathname.startsWith("/stories/new") ||
        location.pathname.startsWith("/stories/edit")
      );
    }
    return location.pathname.startsWith(path);
  };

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
    { to: "/library", label: "Library", icon: BookMarked, auth: true },
    { to: "/studio/new", label: "Create Bot", icon: UserPlus, auth: true },
    { to: "/stories/new", label: "Write", icon: Feather, auth: true },
    { to: "/stories/import", label: "Import", icon: BookUp, auth: true },
    { to: "/personas", label: "Personas", icon: Users, auth: true },
  ];

  const mobilePrimary = railItems.slice(0, 4);

  return (
    <>
      {/* Top Cosmic Glassmorphic Header */}
      <header className="sticky top-0 z-40 shrink-0 border-b border-violet-500/15 bg-[#0d1021]/92 backdrop-blur-xl">
        <div className="flex h-13 items-center justify-between gap-2 px-2.5 sm:h-16 sm:gap-4 sm:px-6">
          {/* Mobile Left Hamburger (clean slide-over drawer like native apps) */}
          <button
            type="button"
            onClick={() => {
              setCreateSheetOpen(false);
              setDrawerOpen(true);
            }}
            aria-label="Open menu"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-400/20 bg-[#151830] text-zinc-200 transition hover:border-violet-400/50 md:hidden"
          >
            <Menu className="h-4.5 w-4.5" />
          </button>

          {/* Desktop Brand Mark */}
          <Link to="/" className="hidden shrink-0 items-center gap-2.5 md:flex">
            <img
              src="/logo.jpg"
              alt={BRAND.name}
              className="h-10 w-10 rounded-xl border border-violet-400/40 object-cover shadow-lg shadow-violet-500/30"
            />
            <span className="text-base font-extrabold tracking-tight text-white">{BRAND.name}</span>
          </Link>

          {/* Centered Glowing Pill Search Bar */}
          <form onSubmit={handleGlobalSearch} className="min-w-0 flex-1 max-w-xl">
            <div className="relative flex items-center rounded-full border border-violet-400/25 bg-[#151830]/90 pl-3 pr-1 py-0.5 shadow-inner transition focus-within:border-violet-400/70 focus-within:shadow-[0_0_20px_rgba(139,92,246,0.25)] sm:pl-4 sm:pr-1.5 sm:py-1">
              <Search className="h-3.5 w-3.5 shrink-0 text-violet-300/70 sm:h-4 sm:w-4" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search..."
                className="w-full min-w-0 bg-transparent px-2 py-1 text-xs text-zinc-100 placeholder-zinc-400/80 outline-none sm:px-3 sm:text-sm"
              />
              <button
                type="submit"
                aria-label="Search"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-md shadow-violet-500/40 transition hover:brightness-110 sm:h-7 sm:w-7"
              >
                <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              </button>
            </div>
          </form>

          {/* Right User / Auth Controls */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <Link
              to="/plus"
              title={user?.plan_tier === "plus" ? "Fablecast Plus" : "Upgrade to Plus"}
              className={`inline-flex items-center justify-center gap-1 rounded-full border p-2 text-xs font-bold transition sm:px-3 sm:py-1.5 ${
                user?.plan_tier === "plus"
                  ? "border-amber-400/50 bg-amber-400/15 text-amber-200"
                  : "border-violet-400/30 bg-violet-500/15 text-violet-200 hover:border-amber-400/50 hover:text-amber-200"
              }`}
            >
              <Crown className="h-3.5 w-3.5 text-amber-300" />
              <span className="hidden sm:inline">
                {user?.plan_tier === "plus" ? "Plus" : "Go Plus"}
              </span>
            </Link>
            {user ? (
              <>
                <Link
                  to="/library"
                  className="flex items-center gap-2 rounded-full border border-violet-400/25 bg-[#161933] p-0.5 md:py-1 md:pl-1.5 md:pr-3 text-xs font-semibold text-zinc-100 transition hover:border-violet-400/55"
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
                  className="hidden rounded-full border border-white/10 bg-[#151830] p-2 text-zinc-400 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-300 md:inline-flex"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <Link
                to="/auth"
                className="cosmic-glow-btn rounded-full px-3 py-1.5 text-[11px] font-bold text-white transition sm:px-4 sm:py-2 sm:text-xs"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Left Fixed Icon Rail (Desktop) */}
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

      {/* Mobile Left Slide-Over Navigation Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/70 backdrop-blur-sm md:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="flex h-full w-[270px] max-w-[82vw] flex-col justify-between border-r border-violet-500/25 bg-[#0e1124] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <Link
                  to="/"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-2.5"
                >
                  <img
                    src="/logo.jpg"
                    alt={BRAND.name}
                    className="h-9 w-9 rounded-xl border border-violet-400/40 object-cover"
                  />
                  <span className="text-base font-extrabold text-white">{BRAND.name}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close menu"
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Primary Quick Create CTA */}
              <Link
                to={user ? "/studio/new" : "/auth"}
                onClick={() => setDrawerOpen(false)}
                className="cosmic-glow-btn flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                Create Character Bot
              </Link>

              <nav className="space-y-1">
                {railItems.map((item) => {
                  const Icon = item.icon;
                  const target = item.auth && !user ? "/auth" : item.to;
                  const active = isActive(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={target}
                      onClick={() => setDrawerOpen(false)}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                        active
                          ? "bg-violet-500/20 text-white ring-1 ring-violet-400/40"
                          : "text-zinc-300 hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      <Icon className={`h-4 w-4 ${active ? "text-violet-300" : "text-zinc-400"}`} />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="space-y-2.5 border-t border-white/10 pt-3">
              <Link
                to="/plus"
                onClick={() => setDrawerOpen(false)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 py-2.5 text-xs font-bold text-amber-200"
              >
                <Crown className="h-4 w-4" />
                {user?.plan_tier === "plus" ? "Manage Fablecast Plus" : "Upgrade to Fablecast Plus"}
              </Link>

              {user ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#14172e] px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-white">{user.display_name}</p>
                    <p className="truncate text-[10px] text-zinc-400">@{user.username}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      logout();
                      navigate("/");
                    }}
                    title="Sign out"
                    className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/15"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <Link
                  to="/auth"
                  onClick={() => setDrawerOpen(false)}
                  className="block w-full rounded-xl border border-violet-400/30 bg-white/5 py-2 text-center text-xs font-bold text-white"
                >
                  Sign In / Sign Up
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Compact Bottom Tab Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 flex h-[56px] items-center justify-around border-t border-violet-500/20 bg-[#0d1021]/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        {mobilePrimary.map((item) => {
          const Icon = item.icon;
          const target = item.auth && !user ? "/auth" : item.to;
          const active = isActive(item.to);
          return (
            <Link
              key={item.to}
              to={target}
              onClick={() => setCreateSheetOpen(false)}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-semibold ${
                active ? "text-violet-300" : "text-zinc-400"
              }`}
            >
              <Icon className="h-[19px] w-[19px]" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setCreateSheetOpen((v) => !v)}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-semibold ${
            createSheetOpen ? "text-fuchsia-300" : "text-zinc-400"
          }`}
        >
          {createSheetOpen ? (
            <X className="h-[19px] w-[19px]" />
          ) : (
            <Plus className="h-[19px] w-[19px]" />
          )}
          <span>Create</span>
        </button>
      </nav>

      {/* Mobile Compact Create Sheet */}
      {createSheetOpen && (
        <div
          className="fixed inset-0 z-30 flex items-end bg-black/65 pb-[56px] backdrop-blur-sm md:hidden"
          onClick={() => setCreateSheetOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl border-t border-violet-400/30 bg-[#12152c] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
                Create &amp; Studio
              </span>
              <button
                type="button"
                onClick={() => setCreateSheetOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {railItems.slice(4).map((item) => {
                const Icon = item.icon;
                const target = item.auth && !user ? "/auth" : item.to;
                return (
                  <Link
                    key={item.to}
                    to={target}
                    onClick={() => setCreateSheetOpen(false)}
                    className="flex items-center gap-2.5 rounded-2xl border border-violet-400/20 bg-[#181b36] px-3 py-2.5 text-xs font-bold text-zinc-100 active:scale-[0.98]"
                  >
                    <Icon className="h-4 w-4 text-violet-300" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
