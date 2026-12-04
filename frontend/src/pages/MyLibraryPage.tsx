import { Clapperboard, Edit3, Feather, Flame, MessageSquare, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import type { CharacterCard, ChatSessionSummary, StoryCard } from "../types";

const MODE_LABELS: Record<string, string> = {
  split_scene: "Split Scene",
  user_led_plot: "User-Led Plot",
  classic_rp: "Classic RP",
};

export function MyLibraryPage() {
  const [bots, setBots] = useState<CharacterCard[]>([]);
  const [stories, setStories] = useState<StoryCard[]>([]);
  const [chats, setChats] = useState<ChatSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [boostMsg, setBoostMsg] = useState("");

  const handleBoost = async (target_type: "character" | "story", target_id: string, name: string) => {
    setBoostMsg("");
    try {
      const res = await api.boostCreation({ target_type, target_id, hours: 24 });
      setBoostMsg(`"${name}" — ${res.message}`);
      await load();
    } catch (err) {
      setBoostMsg(err instanceof Error ? err.message : "Could not boost right now.");
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const [myBots, myStories, myChats] = await Promise.all([
        api.myCharacters(),
        api.myStories(),
        api.listChats(),
      ]);
      setBots(myBots);
      setStories(myStories);
      setChats(myChats);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleDeleteBot = async (id: string, name: string) => {
    if (!window.confirm(`Delete character "${name}"?`)) return;
    await api.deleteCharacter(id);
    await load();
  };

  const handleDeleteStory = async (id: string, title: string) => {
    if (!window.confirm(`Delete story "${title}"?`)) return;
    await api.deleteStory(id);
    await load();
  };

  const handleDeleteChat = async (id: string) => {
    await api.deleteChat(id);
    await load();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-10">
      {boostMsg && (
        <div className="rounded-2xl border border-amber-400/35 bg-amber-400/10 px-4 py-3 text-xs font-semibold text-amber-200">
          {boostMsg}
        </div>
      )}
      {/* Recent Chats */}
      <section>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-white">Recent Chats</h1>
            <p className="text-sm text-zinc-400">Pick up right where your scene left off.</p>
          </div>
          <Link
            to="/"
            className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            Explore Characters
          </Link>
        </div>

        {loading ? (
          <div className="mt-4 h-28 animate-pulse rounded-2xl bg-[#12121c]" />
        ) : chats.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-white/15 bg-[#11111a] p-8 text-center text-sm text-zinc-400">
            No chats yet. Pick a character from Discover to start your first scene.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {chats.map((chat) => (
              <div
                key={chat.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#12121c] p-4 transition hover:border-violet-500/40"
              >
                <Link to={`/chat/${chat.id}`} className="flex min-w-0 flex-1 items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-bold text-white">
                        {chat.character?.name || chat.title}
                      </h3>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                        {MODE_LABELS[chat.narrative_mode] || chat.narrative_mode}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-zinc-400">
                      {chat.last_message_preview || "Open conversation..."}
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => handleDeleteChat(chat.id)}
                  title="Delete chat"
                  className="rounded-lg p-2 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* My Stories */}
      <section>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-extrabold text-white">My Stories</h2>
            <p className="text-sm text-zinc-400">
              Continue drafting chapters, scan for cast roles, or launch your own stories.
            </p>
          </div>
          <Link
            to="/stories/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-300"
          >
            <Feather className="h-4 w-4" />
            Write Story
          </Link>
        </div>

        {loading ? (
          <div className="mt-4 h-28 animate-pulse rounded-2xl bg-[#12121c]" />
        ) : stories.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-white/15 bg-[#11111a] p-8 text-center text-sm text-zinc-400">
            You haven&apos;t written any stories yet.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stories.map((story) => (
              <div
                key={story.id}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#12121c] p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      to={
                        story.status === "published"
                          ? `/stories/${story.id}`
                          : `/stories/edit/${story.id}`
                      }
                      className="truncate text-base font-bold text-white hover:text-amber-300"
                    >
                      {story.title}
                    </Link>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        story.status === "published"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-white/10 text-zinc-300"
                      }`}
                    >
                      {story.status}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-zinc-400">
                    {story.synopsis || "Draft manuscript"}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/5 pt-3">
                  <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                    <Clapperboard className="h-3.5 w-3.5 text-amber-300" />
                    {story.roles.length} roles • {story.chapter_count} ch
                  </span>
                  <div className="flex items-center gap-1.5">
                    {story.status === "published" && (
                      <button
                        type="button"
                        onClick={() => handleBoost("story", story.id, story.title)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 px-2 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-400/20"
                      >
                        <Flame className="h-3 w-3" />
                        {story.is_featured ? "Featured" : "Boost"}
                      </button>
                    )}
                    <Link
                      to={`/stories/edit/${story.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDeleteStory(story.id, story.title)}
                      className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* My Created Character Bots */}
      <section>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-extrabold text-white">My Character Bots</h2>
            <p className="text-sm text-zinc-400">
              Manage visibility, deep personality definitions, and story-casting permissions.
            </p>
          </div>
          <Link
            to="/studio/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
          >
            <Plus className="h-4 w-4" />
            New Character Bot
          </Link>
        </div>

        {loading ? (
          <div className="mt-4 h-28 animate-pulse rounded-2xl bg-[#12121c]" />
        ) : bots.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-white/15 bg-[#11111a] p-8 text-center text-sm text-zinc-400">
            You haven&apos;t created any character bots yet.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {bots.map((bot) => (
              <div
                key={bot.id}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#12121c] p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      to={`/characters/${bot.id}`}
                      className="truncate text-base font-bold text-white hover:text-violet-300"
                    >
                      {bot.name}
                    </Link>
                    <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-300">
                      {bot.visibility}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-zinc-400">
                    {bot.tagline || bot.short_description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/5 pt-3">
                  <span className="text-xs text-zinc-500">{bot.chat_count} chats</span>
                  <div className="flex items-center gap-1.5">
                    {bot.visibility === "public" && (
                      <button
                        type="button"
                        onClick={() => handleBoost("character", bot.id, bot.name)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 px-2 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-400/20"
                      >
                        <Flame className="h-3 w-3" />
                        {bot.is_featured ? "Featured" : "Boost"}
                      </button>
                    )}
                    <Link
                      to={`/studio/edit/${bot.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDeleteBot(bot.id, bot.name)}
                      className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
