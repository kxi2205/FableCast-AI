import {
  CheckCircle2,
  Clapperboard,
  FilePlus2,
  Globe,
  Plus,
  Save,
  ScanSearch,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { RichStoryEditor } from "../components/RichStoryEditor";
import { api } from "../lib/api";
import type { RoleSlotType, StoryDetail, StoryRole } from "../types";

const GENRES = ["fantasy", "sci-fi", "romance", "mystery", "thriller", "historical", "drama", "anime"];

const SLOT_OPTIONS: { value: RoleSlotType; label: string }[] = [
  { value: "male_lead", label: "Male Lead" },
  { value: "female_lead", label: "Female Lead" },
  { value: "supporting", label: "Supporting" },
  { value: "antagonist", label: "Antagonist" },
  { value: "custom", label: "Custom Role" },
];

interface PublishDraftRole {
  id: string;
  slot_type: RoleSlotType;
  role_name: string;
  character_name: string;
  role_description: string;
  default_personality: string;
  is_recastable: boolean;
  source: string;
  keep: boolean;
}

export function StoryStudioPage() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();

  // New story creation state (when /stories/new)
  const [newTitle, setNewTitle] = useState("");
  const [newGenre, setNewGenre] = useState("fantasy");
  const [newSynopsis, setNewSynopsis] = useState("");
  const [creating, setCreating] = useState(false);

  // Loaded story workspace state
  const [story, setStory] = useState<StoryDetail | null>(null);
  const [activeChapterId, setActiveChapterId] = useState<string>("");
  const [chapterTitle, setChapterTitle] = useState("");
  const [chapterHtml, setChapterHtml] = useState("<p></p>");
  const [storyTitle, setStoryTitle] = useState("");
  const [storyGenre, setStoryGenre] = useState("fantasy");
  const [storySynopsis, setStorySynopsis] = useState("");
  const [storyLore, setStoryLore] = useState("");

  // Live Cast side panel state
  const [addingRole, setAddingRole] = useState(false);
  const [roleCharName, setRoleCharName] = useState("");
  const [roleSlot, setRoleSlot] = useState<RoleSlotType>("male_lead");
  const [roleLabel, setRoleLabel] = useState("Male Lead");
  const [roleDesc, setRoleDesc] = useState("");
  const [rolePersonality, setRolePersonality] = useState("");
  const [roleRecastable, setRoleRecastable] = useState(true);

  // Status & Modals
  const [mobilePane, setMobilePane] = useState<"write" | "chapters" | "cast">("write");
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [statusNote, setStatusNote] = useState("");
  const [error, setError] = useState("");

  // Publish Verification Modal
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [preparingPublish, setPreparingPublish] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [reviewRoles, setReviewRoles] = useState<PublishDraftRole[]>([]);

  useEffect(() => {
    if (!id) {
      setStory(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .getStory(id)
      .then((s) => {
        setStory(s);
        setStoryTitle(s.title);
        setStoryGenre(s.genre);
        setStorySynopsis(s.synopsis);
        setStoryLore(s.world_lore);
        if (s.chapters.length > 0) {
          setActiveChapterId(s.chapters[0].id);
          setChapterTitle(s.chapters[0].title);
          setChapterHtml(s.chapters[0].content_html || "<p></p>");
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load story."))
      .finally(() => setLoading(false));
  }, [id]);

  const handleCreateStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    setError("");
    try {
      const created = await api.createStory({
        title: newTitle.trim(),
        genre: newGenre,
        synopsis: newSynopsis.trim(),
      });
      navigate(`/stories/edit/${created.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create story.");
    } finally {
      setCreating(false);
    }
  };

  const activeChapter = story?.chapters.find((c) => c.id === activeChapterId) || null;

  const selectChapter = async (chapterId: string) => {
    if (!story || chapterId === activeChapterId) return;
    // Save current chapter before switching
    if (activeChapterId) {
      await saveCurrentChapter(true);
    }
    const target = story.chapters.find((c) => c.id === chapterId);
    if (target) {
      setActiveChapterId(target.id);
      setChapterTitle(target.title);
      setChapterHtml(target.content_html || "<p></p>");
    }
  };

  const saveCurrentChapter = async (silent = false) => {
    if (!story || !activeChapterId) return;
    if (!silent) setSaving(true);
    setError("");
    try {
      const [updatedStory, updatedCh] = await Promise.all([
        api.updateStory(story.id, {
          title: storyTitle.trim() || story.title,
          genre: storyGenre,
          synopsis: storySynopsis,
          world_lore: storyLore,
        }),
        api.updateChapter(story.id, activeChapterId, {
          title: chapterTitle.trim() || "Untitled Chapter",
          content_html: chapterHtml,
        }),
      ]);
      setStory({
        ...updatedStory,
        chapters: updatedStory.chapters.map((c) => (c.id === updatedCh.id ? updatedCh : c)),
      });
      if (!silent) setStatusNote("Saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      if (!silent) setSaving(false);
    }
  };

  const handleAddChapter = async () => {
    if (!story) return;
    await saveCurrentChapter(true);
    const nextNum = story.chapters.length + 1;
    const ch = await api.addChapter(story.id, {
      title: `Chapter ${nextNum}`,
      content_html: "<p></p>",
    });
    const refreshed = await api.getStory(story.id);
    setStory(refreshed);
    setActiveChapterId(ch.id);
    setChapterTitle(ch.title);
    setChapterHtml(ch.content_html || "<p></p>");
  };

  const handleDeleteChapter = async (chapterId: string) => {
    if (!story || story.chapters.length <= 1) return;
    await api.deleteChapter(story.id, chapterId);
    const refreshed = await api.getStory(story.id);
    setStory(refreshed);
    if (refreshed.chapters.length > 0) {
      setActiveChapterId(refreshed.chapters[0].id);
      setChapterTitle(refreshed.chapters[0].title);
      setChapterHtml(refreshed.chapters[0].content_html || "<p></p>");
    }
  };

  const handleScanChapterCast = async () => {
    if (!story || !activeChapterId) return;
    setScanning(true);
    setError("");
    setStatusNote("");
    try {
      await saveCurrentChapter(true);
      const res = await api.scanChapterCast(story.id, activeChapterId);
      const refreshed = await api.getStory(story.id);
      setStory(refreshed);
      setStatusNote(
        `Scanned chapter: ${res.newly_added_count} new character(s) found, ${res.plot_beats.length} plot beat(s) indexed.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cast scan failed.");
    } finally {
      setScanning(false);
    }
  };

  const handleAddRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!story || !roleCharName.trim()) return;
    setError("");
    try {
      await api.addRole(story.id, {
        slot_type: roleSlot,
        role_name: roleLabel.trim() || roleSlot.replace("_", " "),
        character_name: roleCharName.trim(),
        role_description: roleDesc.trim(),
        default_personality: rolePersonality.trim(),
        is_recastable: roleRecastable,
      });
      const refreshed = await api.getStory(story.id);
      setStory(refreshed);
      setRoleCharName("");
      setRoleDesc("");
      setRolePersonality("");
      setAddingRole(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add cast member.");
    }
  };

  const handleConfirmRole = async (role: StoryRole) => {
    if (!story) return;
    await api.updateRole(story.id, role.id, { is_confirmed: true });
    setStory(await api.getStory(story.id));
  };

  const handleToggleRecastable = async (role: StoryRole) => {
    if (!story) return;
    await api.updateRole(story.id, role.id, { is_recastable: !role.is_recastable });
    setStory(await api.getStory(story.id));
  };

  const handleDeleteRole = async (roleId: string) => {
    if (!story) return;
    await api.deleteRole(story.id, roleId);
    setStory(await api.getStory(story.id));
  };

  const handleOpenPublishReview = async () => {
    if (!story) return;
    setPreparingPublish(true);
    setError("");
    try {
      await saveCurrentChapter(true);
      const review = await api.preparePublishStory(story.id);
      setReviewRoles(
        review.roles.map((r) => ({
          id: r.id,
          slot_type: r.slot_type,
          role_name: r.role_name,
          character_name: r.character_name,
          role_description: r.role_description,
          default_personality: r.default_personality,
          is_recastable: r.is_recastable,
          source: r.source,
          keep: true,
        }))
      );
      setPublishModalOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not prepare publish review.");
    } finally {
      setPreparingPublish(false);
    }
  };

  const handleConfirmPublish = async () => {
    if (!story) return;
    setPublishing(true);
    setError("");
    try {
      const published = await api.publishStory(
        story.id,
        reviewRoles.map(({ source: _source, ...rest }) => rest)
      );
      setStory(published);
      setPublishModalOpen(false);
      navigate(`/stories/${published.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Publish failed.");
    } finally {
      setPublishing(false);
    }
  };

  // --- Initial Create Screen ---
  if (!id) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <div className="rounded-3xl border border-white/10 bg-[#12121c] p-7">
          <h1 className="text-2xl font-extrabold text-white">Start a New Story</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Write chapters in a real doc editor, track cast roles live in a side panel, and let
            readers recast any character bot on Fablecast AI into your world.
          </p>

          <form onSubmit={handleCreateStory} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Story Title *
              </label>
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Ashes of the Velvet Throne"
                className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">Genre</label>
              <select
                value={newGenre}
                onChange={(e) => setNewGenre(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm capitalize text-white outline-none focus:border-violet-500"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Synopsis / Premise
              </label>
              <textarea
                rows={4}
                value={newSynopsis}
                onChange={(e) => setNewSynopsis(e.target.value)}
                placeholder="What is the hook, setting, and central conflict of your story?"
                className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
              />
            </div>

            {error && <p className="text-xs text-rose-300">{error}</p>}

            <button
              type="submit"
              disabled={creating}
              className="w-full rounded-xl bg-violet-600 py-3 text-sm font-bold text-white shadow-lg shadow-violet-600/25 hover:bg-violet-500 disabled:opacity-60"
            >
              {creating ? "Opening Story Studio..." : "Create Draft & Open Editor →"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (loading || !story) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10">
        <div className="h-[75vh] animate-pulse rounded-3xl bg-[#12121c]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
      {/* Top Studio Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#12121c] px-4 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <input
            value={storyTitle}
            onChange={(e) => setStoryTitle(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-lg font-extrabold text-white outline-none focus:text-violet-200"
            placeholder="Story Title"
          />
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
              story.status === "published"
                ? "bg-emerald-500/15 text-emerald-300"
                : "bg-zinc-700/50 text-zinc-300"
            }`}
          >
            {story.status}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {statusNote && <span className="text-xs text-emerald-300">{statusNote}</span>}
          <button
            type="button"
            onClick={() => saveCurrentChapter(false)}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : "Save"}
          </button>

          <button
            type="button"
            onClick={handleScanChapterCast}
            disabled={scanning}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/20 disabled:opacity-50"
          >
            <ScanSearch className="h-3.5 w-3.5" />
            {scanning ? "Scanning..." : "Scan Chapter for Cast"}
          </button>

          <button
            type="button"
            onClick={handleOpenPublishReview}
            disabled={preparingPublish}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-violet-600/25 hover:bg-violet-500 disabled:opacity-50"
          >
            <Globe className="h-3.5 w-3.5" />
            {preparingPublish
              ? "Curating Cast..."
              : story.status === "published"
                ? "Review Cast & Update"
                : "Review Cast & Publish"}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Mobile Studio Pane Tabs */}
      <div className="mb-3 grid grid-cols-3 rounded-xl border border-violet-400/20 bg-[#12152c] p-1 lg:hidden">
        {[
          { id: "write" as const, label: "Write" },
          { id: "chapters" as const, label: `Chapters (${story.chapters.length})` },
          { id: "cast" as const, label: `Cast (${story.roles.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMobilePane(t.id)}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              mobilePane === t.id ? "bg-violet-600 text-white" : "text-zinc-400"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 3-Column Doc Workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Chapters & Story Details */}
        <aside className={`${mobilePane === "chapters" ? "block" : "hidden"} space-y-4 lg:col-span-3 lg:block`}>
          <div className="rounded-2xl border border-white/10 bg-[#12121c] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Chapters</h2>
              <button
                type="button"
                onClick={handleAddChapter}
                className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-white/10"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
            <div className="space-y-1.5">
              {story.chapters.map((ch) => (
                <div
                  key={ch.id}
                  className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                    ch.id === activeChapterId
                      ? "bg-violet-600/20 text-white border border-violet-500/40"
                      : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectChapter(ch.id)}
                    className="flex-1 truncate text-left font-medium"
                  >
                    {ch.chapter_number}. {ch.title}
                  </button>
                  {story.chapters.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteChapter(ch.id)}
                      className="ml-2 text-zinc-500 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-white/10 bg-[#12121c] p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Story Details
            </h2>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-zinc-400">Genre</label>
              <select
                value={storyGenre}
                onChange={(e) => setStoryGenre(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs capitalize text-white outline-none"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-zinc-400">Synopsis</label>
              <textarea
                rows={3}
                value={storySynopsis}
                onChange={(e) => setStorySynopsis(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-zinc-400">
                World Lore &amp; Rules
              </label>
              <textarea
                rows={4}
                value={storyLore}
                onChange={(e) => setStoryLore(e.target.value)}
                placeholder="Magic rules, factions, timeline, or setting details for the AI Director..."
                className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white outline-none"
              />
            </div>
          </div>
        </aside>

        {/* Center: Tiptap Rich Document Editor */}
        <main className={`${mobilePane === "write" ? "block" : "hidden"} space-y-3 lg:col-span-6 lg:block`}>
          <input
            value={chapterTitle}
            onChange={(e) => setChapterTitle(e.target.value)}
            placeholder="Chapter Title"
            className="w-full rounded-2xl border border-white/10 bg-[#12121c] px-4 py-2.5 text-base font-bold text-white outline-none focus:border-violet-500"
          />

          <RichStoryEditor
            chapterKey={activeChapterId}
            content={chapterHtml}
            onChange={setChapterHtml}
          />

          {activeChapter && activeChapter.extracted_plot_beats.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-[#12121c] p-4">
              <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-300">
                <Sparkles className="h-3.5 w-3.5" />
                Indexed Chapter Plot Beats
              </p>
              <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-zinc-300">
                {activeChapter.extracted_plot_beats.map((beat, idx) => (
                  <li key={idx}>{beat}</li>
                ))}
              </ul>
            </div>
          )}
        </main>

        {/* Right: Live Cast & Roles Side Panel */}
        <aside className={`${mobilePane === "cast" ? "block" : "hidden"} space-y-3 lg:col-span-3 lg:block`}>
          <div className="rounded-2xl border border-white/10 bg-[#12121c] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Users className="h-4 w-4" />
                Story Cast &amp; Roles ({story.roles.length})
              </h2>
              <button
                type="button"
                onClick={() => setAddingRole((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-500"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Cast
              </button>
            </div>

            <p className="mb-3 text-[11px] leading-relaxed text-zinc-400">
              Add roles manually as you write, or click <strong>Scan Chapter for Cast</strong> to
              detect characters automatically.
            </p>

            {addingRole && (
              <form
                onSubmit={handleAddRole}
                className="mb-4 space-y-2.5 rounded-xl border border-violet-500/30 bg-[#0b0b12] p-3"
              >
                <input
                  required
                  value={roleCharName}
                  onChange={(e) => setRoleCharName(e.target.value)}
                  placeholder="Default Character Name (e.g., Julian)"
                  className="w-full rounded-lg border border-white/10 bg-[#12121c] px-2.5 py-1.5 text-xs text-white outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={roleSlot}
                    onChange={(e) => {
                      const val = e.target.value as RoleSlotType;
                      setRoleSlot(val);
                      const opt = SLOT_OPTIONS.find((o) => o.value === val);
                      if (opt) setRoleLabel(opt.label);
                    }}
                    className="rounded-lg border border-white/10 bg-[#12121c] px-2 py-1.5 text-xs text-white outline-none"
                  >
                    {SLOT_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <input
                    value={roleLabel}
                    onChange={(e) => setRoleLabel(e.target.value)}
                    placeholder="Role Label"
                    className="rounded-lg border border-white/10 bg-[#12121c] px-2 py-1.5 text-xs text-white outline-none"
                  />
                </div>
                <textarea
                  rows={2}
                  value={roleDesc}
                  onChange={(e) => setRoleDesc(e.target.value)}
                  placeholder="Role in the plot..."
                  className="w-full rounded-lg border border-white/10 bg-[#12121c] px-2.5 py-1.5 text-xs text-white outline-none"
                />
                <input
                  value={rolePersonality}
                  onChange={(e) => setRolePersonality(e.target.value)}
                  placeholder="Default personality (used if unfilled)"
                  className="w-full rounded-lg border border-white/10 bg-[#12121c] px-2.5 py-1.5 text-xs text-white outline-none"
                />
                <label className="flex items-center gap-2 text-[11px] text-zinc-300">
                  <input
                    type="checkbox"
                    checked={roleRecastable}
                    onChange={(e) => setRoleRecastable(e.target.checked)}
                    className="accent-amber-400"
                  />
                  Allow readers to recast with platform bots
                </label>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAddingRole(false)}
                    className="rounded-lg px-2.5 py-1 text-xs text-zinc-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-violet-600 px-3 py-1 text-xs font-semibold text-white hover:bg-violet-500"
                  >
                    Save Role
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {story.roles.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 p-5 text-center text-xs text-zinc-500">
                  No cast members yet. Add roles above or write a scene and scan it!
                </div>
              ) : (
                story.roles.map((role) => (
                  <div
                    key={role.id}
                    className="rounded-xl border border-white/10 bg-[#0d0d16] p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-bold text-white">{role.character_name}</span>
                        <span className="ml-1.5 rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200">
                          {role.role_name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteRole(role.id)}
                        className="text-zinc-500 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {role.source === "ai_detected" && !role.is_confirmed && (
                      <div className="mt-1.5 flex items-center justify-between rounded-lg bg-amber-400/10 px-2 py-1 text-[10px] text-amber-200">
                        <span>AI-detected from text</span>
                        <button
                          type="button"
                          onClick={() => handleConfirmRole(role)}
                          className="inline-flex items-center gap-1 font-bold hover:underline"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Confirm
                        </button>
                      </div>
                    )}

                    {role.role_description && (
                      <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
                        {role.role_description}
                      </p>
                    )}

                    <div className="mt-2 flex items-center justify-between border-t border-white/5 pt-2">
                      <button
                        type="button"
                        onClick={() => handleToggleRecastable(role)}
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                          role.is_recastable ? "text-amber-300" : "text-zinc-500"
                        }`}
                      >
                        <Clapperboard className="h-3 w-3" />
                        {role.is_recastable ? "Recastable" : "Locked Default"}
                      </button>
                      <span className="text-[10px] uppercase text-zinc-500">
                        {role.slot_type.replace("_", " ")}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Publish-Time Cast Verification Modal */}
      {publishModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#12121c] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-white">
                  Confirm Your Story Cast &amp; Roles
                </h2>
                <p className="text-xs text-zinc-400">
                  Verify that these detected &amp; authored roles look right before publishing.
                  Readers will be able to recast bots into every checked role.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPublishModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-6">
              {reviewRoles.length === 0 ? (
                <p className="text-center text-sm text-zinc-400">
                  No character roles detected yet — you can still publish or cancel and add roles in
                  the Cast panel.
                </p>
              ) : (
                reviewRoles.map((r, idx) => (
                  <div
                    key={r.id}
                    className={`space-y-2.5 rounded-2xl border p-4 ${
                      r.keep
                        ? "border-white/10 bg-[#0c0c14]"
                        : "border-rose-500/20 bg-rose-500/5 opacity-60"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs font-bold text-white">
                        <input
                          type="checkbox"
                          checked={r.keep}
                          onChange={(e) =>
                            setReviewRoles((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, keep: e.target.checked } : item
                              )
                            )
                          }
                          className="accent-violet-500"
                        />
                        Keep in Story
                        {r.source === "ai_detected" && (
                          <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                            Auto-Detected
                          </span>
                        )}
                      </label>

                      <label className="flex items-center gap-1.5 text-xs text-amber-200">
                        <input
                          type="checkbox"
                          checked={r.is_recastable}
                          onChange={(e) =>
                            setReviewRoles((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, is_recastable: e.target.checked } : item
                              )
                            )
                          }
                          className="accent-amber-400"
                        />
                        Recastable
                      </label>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        value={r.character_name}
                        onChange={(e) =>
                          setReviewRoles((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, character_name: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Character Name"
                        className="rounded-lg border border-white/10 bg-[#12121c] px-2.5 py-1.5 text-xs text-white outline-none"
                      />
                      <select
                        value={r.slot_type}
                        onChange={(e) =>
                          setReviewRoles((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, slot_type: e.target.value as RoleSlotType }
                                : item
                            )
                          )
                        }
                        className="rounded-lg border border-white/10 bg-[#12121c] px-2.5 py-1.5 text-xs text-white outline-none"
                      >
                        {SLOT_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      <input
                        value={r.role_name}
                        onChange={(e) =>
                          setReviewRoles((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, role_name: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Role Label"
                        className="rounded-lg border border-white/10 bg-[#12121c] px-2.5 py-1.5 text-xs text-white outline-none"
                      />
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-white/10 px-6 py-4">
              <button
                type="button"
                onClick={() => setPublishModalOpen(false)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/5"
              >
                Back to Editor
              </button>
              <button
                type="button"
                onClick={handleConfirmPublish}
                disabled={publishing}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-5 py-2 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {publishing ? "Publishing..." : "Confirm Cast & Publish Story"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
