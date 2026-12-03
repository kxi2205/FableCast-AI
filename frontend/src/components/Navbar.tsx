import { BookOpen, Clapperboard, Compass, Feather, LogOut, Plus, Sparkles, User as UserIcon, Users } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { BRAND } from "../config/brand";
import { useAuth } from "../context/AuthContext";

export function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = (path: string) =>
    path === "/" ? location.pathname === "/" : location.pathname.startsWith(path);

  const navLinkClass = (path: string) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      isActive(path)
        ? "bg-white/10 text-white"
        : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100"
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#09090f]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link to="/" className="group flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-amber-400 shadow-lg shadow-violet-500/25">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <div className="leading-tight">
              <span className="text-base font-extrabold tracking-tight text-white">
                {BRAND.name}
              </span>
              <span className="block text-[10px] font-medium uppercase tracking-widest text-violet-300/80">
                Beta Studio
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            <Link to="/" className={navLinkClass("/")}>
              <Compass className="h-4 w-4" />
              Characters
            </Link>
            <Link to="/stories" className={navLinkClass("/stories")}>
              <Clapperboard className="h-4 w-4 text-amber-300" />
              Stories
            </Link>
            {user && (
              <>
                <Link to="/library" className={navLinkClass("/library")}>
                  <BookOpen className="h-4 w-4" />
                  My Library
                </Link>
                <Link to="/personas" className={navLinkClass("/personas")}>
                  <Users className="h-4 w-4" />
                  Personas
                </Link>
              </>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to={user ? "/stories/new" : "/auth"}
            className="hidden items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2 text-sm font-semibold text-amber-200 transition hover:bg-amber-400/20 sm:inline-flex"
          >
            <Feather className="h-4 w-4" />
            Write Story
          </Link>
          <Link
            to={user ? "/studio/new" : "/auth"}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:bg-violet-500"
          >
            <Plus className="h-4 w-4" />
            Create Bot
          </Link>

          {user ? (
            <div className="flex items-center gap-2">
              <Link
                to="/library"
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-zinc-200 transition hover:bg-white/10"
              >
                <UserIcon className="h-4 w-4 text-violet-300" />
                <span className="hidden max-w-[110px] truncate sm:inline">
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
                className="rounded-xl border border-white/10 p-2 text-zinc-400 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/auth"
              className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-zinc-100 transition hover:bg-white/10"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
