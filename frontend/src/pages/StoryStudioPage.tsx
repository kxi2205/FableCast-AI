import {
  CheckCircle2,
  ChevronDown,
  Clapperboard,
  FilePlus2,
  Globe,
  Pencil,
  Plus,
  Save,
  ScanSearch,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CosmicSelect } from "../components/CosmicSelect";
import { InfoTooltip } from "../components/InfoTooltip";
import { RichStoryEditor } from "../components/RichStoryEditor";
import { api } from "../lib/api";
import type { RoleSlotType, StoryDetail, StoryRole } from "../types";

const PRESET_STORY_TAGS: { value: string; label: string }[] = [
  { value: "fantasy", label: "Fantasy" },
  { value: "sci-fi", label: "Sci-Fi" },
  { value: "romance", label: "Romance" },
  { value: "mystery", label: "Mystery" },
  { value: "thriller", label: "Thriller" },
  { value: "historical", label: "Historical" },
  { value: "drama", label: "Drama" },
  { value: "anime", label: "Anime" },
  { value: "dark-fantasy", label: "Dark Fantasy" },
  { value: "urban-fantasy", label: "Urban Fantasy" },
  { value: "cyberpunk", label: "Cyberpunk" },
  { value: "enemies-to-lovers", label: "Enemies to Lovers" },
  { value: "slow-burn", label: "Slow Burn" },
  { value: "royalty", label: "Royalty" },
  { value: "supernatural", label: "Supernatural" },
  { value: "horror", label: "Horror" },
  { value: "adventure", label: "Adventure" },
  { value: "comedy", label: "Comedy" },
  { value: "slice-of-life", label: "Slice of Life" },
  { value: "dystopian", label: "Dystopian" },
  { value: "mythology", label: "Mythology" },
  { value: "noir-crime", label: "Noir / Crime" },
  { value: "steampunk", label: "Steampunk" },
  { value: "cozy", label: "Cozy" },
];

const GENRES = PRESET_STORY_TAGS.map((t) => t.value);
const MIN_SYNOPSIS_CHARS = 80;
const MAX_STORY_TAGS = 5;

function normalizeTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s/-]+/g, "")
    .replace(/[\s/]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28);
}

function formatTagLabel(tag: string): string {
  const hit = PRESET_STORY_TAGS.find((t) => t.value === tag);
  if (hit) return hit.label;
  return tag
    .split("-")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
    .join(" ");
}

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
  const [newTags, setNewTags] = useState<string[]>(["fantasy"]);
  const [customTagInput, setCustomTagInput] = useState("");
  const [newCoverUrl, setNewCoverUrl] = useState("");
  const [uploadingCover, setUploadingCover] = useState(false);
  const [newSynopsis, setNewSynopsis] = useState("");
  const [newWorldLore, setNewWorldLore] = useState("");
  const [creating, setCreating] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);

  // Loaded story workspace state
  const [story, setStory] = useState<StoryDetail | null>(null);
  const [activeChapterId, setActiveChapterId] = useState<string>("");
  const [chapterTitle, setChapterTitle] = useState("");
  const [chapterHtml, setChapterHtml] = useState("<p></p>");
  const [storyTitle, setStoryTitle] = useState("");
  const [storyGenre, setStoryGenre] = useState("fantasy");
  const [storyTags, setStoryTags] = useState<string[]>([]);
  const [storySynopsis, setStorySynopsis] = useState("");
  const [storyLore, setStoryLore] = useState("");
  const [storyBookUrl, setStoryBookUrl] = useState("");

  // Live Cast side panel state
  const [addingRole, setAddingRole] = useState(false);
  const [roleCharName, setRoleCharName] = useState("");
  const [roleSlot, setRoleSlot] = useState<RoleSlotType>("male_lead");
  const [roleLabel, setRoleLabel] = useState("Male Lead");
  const [roleDesc, setRoleDesc] = useState("");
  const [rolePersonality, setRolePersonality] = useState("");
  const [roleRecastable, setRoleRecastable] = useState(true);

  // Inline edit role state
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [editRoleCharName, setEditRoleCharName] = useState("");
  const [editRoleSlot, setEditRoleSlot] = useState<RoleSlotType>("supporting");
  const [editRoleLabel, setEditRoleLabel] = useState("");
  const [editRoleDesc, setEditRoleDesc] = useState("");
  const [editRolePersonality, setEditRolePersonality] = useState("");
  const [editRoleRecastable, setEditRoleRecastable] = useState(true);
  const [savingRole, setSavingRole] = useState(false);

  // Status & Modals
  const [mobilePane, setMobilePane] = useState<"write" | "chapters" | "cast" | "plot">("write");
  const [showAllPresetTags, setShowAllPresetTags] = useState(false);
  const [showMobileLore, setShowMobileLore] = useState(false);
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
        setStoryTags(s.tags && s.tags.length > 0 ? s.tags : s.genre ? [s.genre] : []);
        setStorySynopsis(s.synopsis);
        setStoryLore(s.world_lore);
        setStoryBookUrl(s.book_affiliate_url || "");
        if (s.chapters.length > 0) {
          setActiveChapterId(s.chapters[0].id);
          setChapterTitle(s.chapters[0].title);
          setChapterHtml(s.chapters[0].content_html || "<p></p>");
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load story."))
      .finally(() => setLoading(false));
  }, [id]);

  const toggleNewTag = (tagValue: string) => {
    setError("");
    setNewTags((prev) => {
      if (prev.includes(tagValue)) {
        return prev.filter((t) => t !== tagValue);
      }
      if (prev.length >= MAX_STORY_TAGS) return prev;
      return [...prev, tagValue];
    });
  };

  const handleAddCustomTag = () => {
    const cleaned = normalizeTag(customTagInput);
    if (!cleaned) return;
    setError("");
    setNewTags((prev) => {
      if (prev.includes(cleaned)) return prev;
      if (prev.length >= MAX_STORY_TAGS) return prev;
      return [...prev, cleaned];
    });
    setCustomTagInput("");
  };

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingCover(true);
    setError("");
    try {
      const { url } = await api.uploadImage(file);
      setNewCoverUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload cover image.");
    } finally {
      setUploadingCover(false);
    }
  };

  const handleCreateStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    if (newTags.length < 1) {
      setError("Please select at least 1 genre or tag (up to 5).");
      return;
    }
    if (newSynopsis.trim().length < MIN_SYNOPSIS_CHARS) {
      setError(
        `Please write at least ${MIN_SYNOPSIS_CHARS} characters for your synopsis so readers and the AI have a clear story hook.`
      );
      return;
    }
    setCreating(true);
    setError("");
    try {
      const created = await api.createStory({
        title: newTitle.trim(),
        genre: newTags[0],
        tags: newTags,
        cover_url: newCoverUrl.trim(),
        synopsis: newSynopsis.trim(),
        world_lore: newWorldLore.trim(),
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
          tags: storyTags.length > 0 ? storyTags : [storyGenre],
          synopsis: storySynopsis,
          world_lore: storyLore,
          book_affiliate_url: storyBookUrl.trim(),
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
    if (editingRoleId === roleId) setEditingRoleId(null);
    await api.deleteRole(story.id, roleId);
    setStory(await api.getStory(story.id));
  };

  const startEditRole = (role: StoryRole) => {
    setAddingRole(false);
    setEditingRoleId(role.id);
    setEditRoleCharName(role.character_name);
    setEditRoleSlot(role.slot_type);
    setEditRoleLabel(role.role_name);
    setEditRoleDesc(role.role_description || "");
    setEditRolePersonality(role.default_personality || "");
    setEditRoleRecastable(role.is_recastable);
  };

  const handleSaveRoleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!story || !editingRoleId || !editRoleCharName.trim()) return;
    setSavingRole(true);
    setError("");
    try {
      await api.updateRole(story.id, editingRoleId, {
        character_name: editRoleCharName.trim(),
        slot_type: editRoleSlot,
        role_name: editRoleLabel.trim() || editRoleSlot.replace("_", " "),
        role_description: editRoleDesc.trim(),
        default_personality: editRolePersonality.trim(),
        is_recastable: editRoleRecastable,
        is_confirmed: true,
      });
      setStory(await api.getStory(story.id));
      setEditingRoleId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update role.");
    } finally {
      setSavingRole(false);
    }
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

  // --- Initial Create Screen (Full-width 2-Column Studio Layout) ---
  if (!id) {
    const synopsisLen = newSynopsis.trim().length;
    const synopsisReady = synopsisLen >= MIN_SYNOPSIS_CHARS;
    const customSelectedTags = newTags.filter(
      (t) => !PRESET_STORY_TAGS.some((preset) => preset.value === t)
    );

    return (
      <div className="mx-auto w-full max-w-[1600px] px-3 py-3 sm:px-7 sm:py-7">
        <div className="mb-3.5 sm:mb-6">
          <h1 className="text-lg font-extrabold text-white sm:text-3xl">
            <span className="sm:hidden">New Story</span>
            <span className="hidden sm:inline">Start a New Story</span>
          </h1>
          <p className="mt-1 hidden text-sm text-zinc-400 sm:block">
            Write chapters in a rich doc editor, track cast roles live in a side panel, and let
            readers recast any character bot on Fablecast AI into your world.
          </p>
        </div>

        <form onSubmit={handleCreateStory} className="space-y-4 sm:space-y-6">
          <div className="grid grid-cols-1 gap-3.5 sm:gap-6 lg:grid-cols-12">
            {/* Left Column: Cover, Title, Synopsis & World Lore */}
            <div className="cosmic-card space-y-3.5 rounded-2xl p-3.5 sm:space-y-5 sm:rounded-3xl sm:p-6 lg:col-span-7">
              <h2 className="text-xs font-extrabold text-white sm:text-sm">
                Story Identity &amp; Premise
              </h2>

              {/* Cover Preview + Title Row */}
              <div className="flex items-start gap-3 sm:gap-4">
                <div className="flex shrink-0 flex-col items-center gap-1.5 sm:gap-2">
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleUploadCover}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingCover}
                    onClick={() => coverInputRef.current?.click()}
                    title="Upload story cover image"
                    className="group relative flex h-20 w-16 items-center justify-center overflow-hidden rounded-xl border-2 border-violet-400/35 bg-gradient-to-br from-violet-900/40 via-[#12152c] to-amber-900/30 shadow-lg transition hover:border-violet-400 sm:h-24 sm:w-20 sm:rounded-2xl"
                  >
                    {newCoverUrl ? (
                      <img
                        src={newCoverUrl}
                        alt="Story cover preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Clapperboard className="h-6 w-6 text-violet-300/75 sm:h-7 sm:w-7" />
                    )}
                    <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition group-hover:opacity-100">
                      <Upload className="h-4 w-4 text-white" />
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={uploadingCover}
                    onClick={() => coverInputRef.current?.click()}
                    title="Upload cover image"
                    className="inline-flex w-16 items-center justify-center gap-1 rounded-lg border border-violet-400/35 bg-violet-500/15 px-1.5 py-1 text-[10px] font-bold text-violet-200 transition hover:bg-violet-500/25 disabled:opacity-50 sm:w-20 sm:px-2"
                  >
                    <Upload className="h-3 w-3 shrink-0" />
                    {uploadingCover ? "..." : "Cover"}
                  </button>
                </div>

                <div className="min-w-0 flex-1 space-y-2 sm:space-y-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:text-xs">
                      Story Title *
                    </label>
                    <input
                      required
                      maxLength={160}
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="e.g., Ashes of the Velvet Throne"
                      className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-400 sm:px-3.5 sm:py-2.5 sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:text-xs">
                      Cover URL (Optional)
                    </label>
                    <input
                      value={newCoverUrl}
                      onChange={(e) => setNewCoverUrl(e.target.value)}
                      placeholder="Or paste a cover image URL..."
                      className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-400 sm:px-3.5 sm:py-2"
                    />
                  </div>
                </div>
              </div>

              {/* Synopsis / Premise */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2 sm:mb-1.5">
                  <label className="flex items-center text-[11px] font-semibold text-zinc-300 sm:text-xs">
                    Synopsis / Premise *
                    <InfoTooltip text="Write a 1–3 sentence hook explaining the setting, stakes, and central conflict. Readers see this on the Stories page, and the AI uses it to guide the opening scene." />
                  </label>
                  <span
                    className={`text-[10px] font-semibold sm:text-[11px] ${
                      synopsisReady ? "text-emerald-300" : "text-amber-300"
                    }`}
                  >
                    {synopsisReady
                      ? `${synopsisLen}/1000`
                      : `${synopsisLen}/${MIN_SYNOPSIS_CHARS} min`}
                  </span>
                </div>
                <textarea
                  rows={3}
                  required
                  maxLength={1000}
                  value={newSynopsis}
                  onChange={(e) => setNewSynopsis(e.target.value)}
                  placeholder="Describe the setting, conflict, and what pulls the cast together (min 80 chars)..."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-xs leading-relaxed text-white outline-none focus:border-violet-400 sm:min-h-[120px] sm:px-3.5 sm:py-2.5 sm:text-sm"
                />
              </div>

              {/* Optional World Lore — collapsible on mobile */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowMobileLore((v) => !v)}
                  className="flex w-full items-center justify-between rounded-xl border border-violet-400/20 bg-[#0c0e1e] px-3 py-2 text-[11px] font-semibold text-violet-200 sm:hidden"
                >
                  <span>World Rules &amp; Setting Notes (Optional)</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${showMobileLore ? "rotate-180" : ""}`}
                  />
                </button>
                <div className={showMobileLore ? "mt-2 sm:mt-0" : "hidden sm:block"}>
                  <label className="mb-1.5 hidden items-center text-xs font-semibold text-zinc-300 sm:flex">
                    World Rules &amp; Setting Notes (Optional)
                    <InfoTooltip text="Optional background lore—like magic systems, kingdoms, factions, or timeline rules—that every recast character should stay consistent with." />
                  </label>
                  <textarea
                    rows={2}
                    maxLength={4000}
                    value={newWorldLore}
                    onChange={(e) => setNewWorldLore(e.target.value)}
                    placeholder="Optional world lore, magic rules, factions, or key locations..."
                    className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-xs text-white outline-none focus:border-violet-400 sm:min-h-[84px] sm:px-3.5 sm:py-2.5 sm:text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Right Column: Genres & Tags Picker (collapsible on mobile, all 24 on desktop) */}
            <div className="cosmic-card flex flex-col justify-between space-y-3.5 rounded-2xl p-3.5 sm:space-y-5 sm:rounded-3xl sm:p-6 lg:col-span-5">
              <div className="space-y-3 sm:space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center text-xs font-extrabold text-white sm:text-sm">
                      Genres &amp; Tags *
                      <InfoTooltip
                        align="right"
                        text="Pick 1 to 5 genres or tropes that describe your story. Your first selected tag becomes the primary genre badge, and all tags help readers discover your story."
                      />
                    </h2>
                    <p className="mt-0.5 text-[11px] text-zinc-400 sm:text-xs">
                      Pick 1–{MAX_STORY_TAGS} tags.
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold sm:px-2.5 sm:py-1 sm:text-[11px] ${
                      newTags.length >= 1
                        ? "bg-violet-500/20 text-violet-200"
                        : "bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {newTags.length} / {MAX_STORY_TAGS}
                  </span>
                </div>

                {/* Preset Tag Buttons — first 6 + expand chevron on mobile, all 24 on desktop */}
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  {PRESET_STORY_TAGS.map((tag, idx) => {
                    const active = newTags.includes(tag.value);
                    const disabled = !active && newTags.length >= MAX_STORY_TAGS;
                    const hideMobile = !showAllPresetTags && !active && idx >= 6;
                    return (
                      <button
                        key={tag.value}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggleNewTag(tag.value)}
                        className={`${hideMobile ? "hidden sm:inline-flex" : "inline-flex"} rounded-full border px-2.5 py-1 text-[11px] font-semibold transition sm:px-3 sm:py-1.5 sm:text-xs ${
                          active
                            ? "border-violet-400 bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md shadow-violet-600/25"
                            : disabled
                              ? "cursor-not-allowed border-white/5 bg-[#0c0e1e]/60 text-zinc-600"
                              : "border-violet-400/20 bg-[#0c0e1e] text-zinc-300 hover:border-violet-400/55 hover:text-white"
                        }`}
                      >
                        {tag.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setShowAllPresetTags((v) => !v)}
                    title={showAllPresetTags ? "Show fewer genres" : "Show all genres & tags"}
                    className="inline-flex items-center gap-0.5 rounded-full border border-violet-400/35 bg-[#151830] px-2.5 py-1 text-[11px] font-semibold text-violet-200 sm:hidden"
                  >
                    <span>{showAllPresetTags ? "Less" : "More"}</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform ${showAllPresetTags ? "rotate-180" : ""}`}
                    />
                  </button>
                </div>

                {/* Custom Tag Input */}
                <div className="border-t border-white/10 pt-3 sm:pt-4">
                  <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                    Add a custom tag
                  </label>
                  <div className="flex gap-1.5 sm:gap-2">
                    <input
                      value={customTagInput}
                      onChange={(e) => setCustomTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddCustomTag();
                        }
                      }}
                      disabled={newTags.length >= MAX_STORY_TAGS}
                      placeholder={
                        newTags.length >= MAX_STORY_TAGS
                          ? `Max ${MAX_STORY_TAGS} tags reached`
                          : "e.g., Time Loop, Heist..."
                      }
                      className="min-w-0 flex-1 rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-400 disabled:opacity-50 sm:py-2"
                    />
                    <button
                      type="button"
                      disabled={newTags.length >= MAX_STORY_TAGS || !customTagInput.trim()}
                      onClick={handleAddCustomTag}
                      title="Add custom tag"
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-violet-400/35 bg-violet-500/15 px-2.5 py-1.5 text-xs font-bold text-violet-200 transition hover:bg-violet-500/25 disabled:opacity-40 sm:px-3 sm:py-2"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  </div>

                  {customSelectedTags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {customSelectedTags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 rounded-full border border-fuchsia-400/45 bg-fuchsia-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-fuchsia-100"
                        >
                          #{formatTagLabel(tag)}
                          <button
                            type="button"
                            onClick={() => toggleNewTag(tag)}
                            aria-label={`Remove ${tag}`}
                            className="rounded-full p-0.5 hover:bg-white/15"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Selected Summary + Submit */}
              <div className="space-y-2.5 border-t border-white/10 pt-3 sm:space-y-3 sm:pt-4">
                {newTags.length > 0 && (
                  <p className="text-[11px] text-zinc-400">
                    Primary genre:{" "}
                    <strong className="text-violet-200">{formatTagLabel(newTags[0])}</strong>
                    {newTags.length > 1 && (
                      <span>
                        {" "}
                        + {newTags.slice(1).map(formatTagLabel).join(", ")}
                      </span>
                    )}
                  </p>
                )}

                {error && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={creating || newTags.length < 1 || !newTitle.trim() || !synopsisReady}
                  className="cosmic-glow-btn w-full rounded-xl py-2.5 text-xs font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-45 sm:py-3 sm:text-sm"
                >
                  {creating ? "Opening Story Studio..." : "Create Draft & Open Editor →"}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    );
  }

  if (loading || !story) {
    return (
      <div className="mx-auto w-full max-w-[1600px] px-4 py-10 sm:px-7">
        <div className="h-[75vh] animate-pulse rounded-3xl bg-[#12121c]" />
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-[1600px] flex-col overflow-hidden px-2 py-2 sm:px-6 sm:py-3">
      {/* Top Studio Bar — 1 compact row on mobile with icon tooltips */}
      <div className="mb-2 flex shrink-0 items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#12121c] px-2.5 py-2 sm:mb-3 sm:rounded-2xl sm:px-4 sm:py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <input
            value={storyTitle}
            onChange={(e) => setStoryTitle(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-sm font-extrabold text-white outline-none focus:text-violet-200 sm:text-lg"
            placeholder="Story Title"
          />
          <span
            className={`hidden shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase sm:inline-flex ${
              story.status === "published"
                ? "bg-emerald-500/15 text-emerald-300"
                : "bg-zinc-700/50 text-zinc-300"
            }`}
          >
            {story.status}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {statusNote && (
            <span className="hidden text-xs text-emerald-300 sm:inline">{statusNote}</span>
          )}
          <button
            type="button"
            onClick={() => saveCurrentChapter(false)}
            disabled={saving}
            title="Save chapter"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 p-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 disabled:opacity-50 sm:px-3.5 sm:py-2"
          >
            <Save className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{saving ? "Saving..." : "Save"}</span>
          </button>

          <button
            type="button"
            onClick={handleScanChapterCast}
            disabled={scanning}
            title="Scan chapter for cast roles"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 p-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/20 disabled:opacity-50 sm:px-3.5 sm:py-2"
          >
            <ScanSearch className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {scanning ? "Scanning..." : "Scan Chapter for Cast"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleOpenPublishReview}
            disabled={preparingPublish}
            title={story.status === "published" ? "Review Cast & Update" : "Review Cast & Publish"}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-2.5 py-2 text-xs font-bold text-white shadow-lg shadow-violet-600/25 hover:bg-violet-500 disabled:opacity-50 sm:px-4"
          >
            <Globe className="h-3.5 w-3.5" />
            <span className="sm:hidden">
              {preparingPublish ? "..." : story.status === "published" ? "Update" : "Publish"}
            </span>
            <span className="hidden sm:inline">
              {preparingPublish
                ? "Curating Cast..."
                : story.status === "published"
                  ? "Review Cast & Update"
                  : "Review Cast & Publish"}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-3 shrink-0 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Mobile Studio Pane Tabs — Write, Chapters, Cast & Plot Beats */}
      <div className="mb-2 grid shrink-0 grid-cols-4 gap-0.5 rounded-xl border border-violet-400/20 bg-[#12152c] p-1 lg:hidden">
        {[
          { id: "write" as const, label: "Write" },
          { id: "chapters" as const, label: `Ch (${story.chapters.length})` },
          { id: "cast" as const, label: `Cast (${story.roles.length})` },
          {
            id: "plot" as const,
            label: `Plot (${activeChapter?.extracted_plot_beats.length ?? 0})`,
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMobilePane(t.id)}
            className={`truncate rounded-lg py-1.5 text-[11px] font-bold transition ${
              mobilePane === t.id ? "bg-violet-600 text-white" : "text-zinc-400"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 3-Column Viewport-Locked Doc Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3.5 overflow-hidden lg:grid-cols-12">
        {/* Left: Chapters & Story Details */}
        <aside
          className={`${mobilePane === "chapters" ? "flex" : "hidden"} min-h-0 flex-col gap-3 overflow-hidden lg:col-span-3 lg:flex`}
        >
          <div className="flex shrink-0 flex-col rounded-2xl border border-white/10 bg-[#12121c] p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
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
            <div className="max-h-28 space-y-1.5 overflow-y-auto pr-0.5">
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
                      title="Delete chapter"
                      className="ml-2 text-zinc-500 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto rounded-2xl border border-white/10 bg-[#12121c] p-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Story Details
            </h2>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-zinc-400">
                Primary Genre
              </label>
              <CosmicSelect
                size="xs"
                ariaLabel="Story Genre"
                value={storyGenre}
                onChange={(val) => {
                  setStoryGenre(val);
                  setStoryTags((prev) => {
                    const rest = prev.filter((t) => t !== val);
                    return [val, ...rest].slice(0, MAX_STORY_TAGS);
                  });
                }}
                options={[
                  ...(GENRES.includes(storyGenre)
                    ? []
                    : [{ value: storyGenre, label: formatTagLabel(storyGenre) }]),
                  ...GENRES.map((g) => ({
                    value: g,
                    label: formatTagLabel(g),
                  })),
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-zinc-400">
                Tags ({storyTags.length}/{MAX_STORY_TAGS})
              </label>
              <div className="flex flex-wrap gap-1.5">
                {storyTags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 rounded-full border border-violet-400/30 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-200"
                  >
                    #{formatTagLabel(t)}
                    {storyTags.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = storyTags.filter((item) => item !== t);
                          setStoryTags(next);
                          if (storyGenre === t && next[0]) setStoryGenre(next[0]);
                        }}
                        className="rounded-full p-0.5 hover:bg-white/15"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
              {storyTags.length < MAX_STORY_TAGS && (
                <div className="mt-1.5 flex gap-1.5">
                  <input
                    value={customTagInput}
                    onChange={(e) => setCustomTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const cleaned = normalizeTag(customTagInput);
                        if (cleaned && !storyTags.includes(cleaned) && storyTags.length < MAX_STORY_TAGS) {
                          setStoryTags((prev) => [...prev, cleaned]);
                          setCustomTagInput("");
                        }
                      }
                    }}
                    placeholder="Add tag & press Enter..."
                    className="flex-1 rounded-lg border border-white/10 bg-[#0b0b12] px-2 py-1 text-[11px] text-white outline-none focus:border-violet-400"
                  />
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-zinc-400">Synopsis</label>
              <textarea
                rows={2}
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
                rows={2}
                value={storyLore}
                onChange={(e) => setStoryLore(e.target.value)}
                placeholder="Magic rules, factions, timeline, or setting details for the AI Director..."
                className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center text-[11px] font-semibold text-zinc-400">
                Published Book Link (Optional)
                <InfoTooltip text="If this story is based on a published book, paste its Amazon or store URL here to show a 'Buy the Book' card. Leave blank to keep it hidden." />
              </label>
              <input
                value={storyBookUrl}
                onChange={(e) => setStoryBookUrl(e.target.value)}
                placeholder="https://www.amazon.com/..."
                className="w-full rounded-lg border border-white/10 bg-[#0b0b12] px-2.5 py-1.5 text-xs text-white outline-none"
              />
            </div>
          </div>
        </aside>

        {/* Center: Tiptap Rich Document Editor (only editor body scrolls) */}
        <main
          className={`${mobilePane === "write" ? "flex" : "hidden"} min-h-0 flex-col gap-2.5 overflow-hidden lg:col-span-6 lg:flex`}
        >
          <input
            value={chapterTitle}
            onChange={(e) => setChapterTitle(e.target.value)}
            placeholder="Chapter Title"
            className="w-full shrink-0 rounded-2xl border border-white/10 bg-[#12121c] px-4 py-2 text-base font-bold text-white outline-none focus:border-violet-500"
          />

          <RichStoryEditor
            chapterKey={activeChapterId}
            content={chapterHtml}
            onChange={setChapterHtml}
          />

          {activeChapter && activeChapter.extracted_plot_beats.length > 0 && (
            <div className="hidden max-h-28 shrink-0 overflow-y-auto rounded-2xl border border-white/10 bg-[#12121c] p-3 lg:block">
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-violet-300">
                Indexed Chapter Plot Beats
              </p>
              <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-zinc-300">
                {activeChapter.extracted_plot_beats.map((beat, idx) => (
                  <li key={idx}>{beat}</li>
                ))}
              </ul>
            </div>
          )}
        </main>

        {/* Mobile Dedicated Plot Beats Panel (frees up 100% height for Write editor) */}
        <section
          className={`${mobilePane === "plot" ? "flex" : "hidden"} min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#12121c] p-3.5 lg:hidden`}
        >
          <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-violet-300">
              Indexed Chapter Plot Beats ({activeChapter?.extracted_plot_beats.length ?? 0})
            </h2>
            <button
              type="button"
              onClick={handleScanChapterCast}
              disabled={scanning}
              title="Re-scan chapter for cast and plot beats"
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-400/20 disabled:opacity-50"
            >
              <ScanSearch className="h-3.5 w-3.5" />
              {scanning ? "Scanning..." : "Scan"}
            </button>
          </div>
          {activeChapter && activeChapter.extracted_plot_beats.length > 0 ? (
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              <ul className="space-y-2">
                {activeChapter.extracted_plot_beats.map((beat, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 rounded-xl border border-white/10 bg-[#0d0d16] p-3 text-xs leading-relaxed text-zinc-200"
                  >
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" />
                    <span>{beat}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 p-6 text-center">
              <p className="text-xs font-semibold text-zinc-300">No plot beats indexed yet</p>
              <p className="mt-1 text-[11px] text-zinc-500">
                Write your chapter and tap <strong className="text-amber-200">Scan</strong> to
                extract cast roles and chapter plot beats.
              </p>
            </div>
          )}
        </section>

        {/* Right: Live Cast & Roles Side Panel (only cast list scrolls) */}
        <aside
          className={`${mobilePane === "cast" ? "flex" : "hidden"} min-h-0 flex-col overflow-hidden lg:col-span-3 lg:flex`}
        >
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#12121c] p-3.5">
            <div className="mb-2.5 flex shrink-0 items-center justify-between">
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

            <p className="mb-2.5 shrink-0 text-[11px] leading-relaxed text-zinc-400">
              Add roles manually as you write, or click <strong>Scan Chapter for Cast</strong> to
              detect characters automatically.
            </p>

            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">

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
                  <CosmicSelect
                    size="xs"
                    ariaLabel="Role Slot"
                    value={roleSlot}
                    onChange={(val) => {
                      const typed = val as RoleSlotType;
                      setRoleSlot(typed);
                      const opt = SLOT_OPTIONS.find((o) => o.value === typed);
                      if (opt) setRoleLabel(opt.label);
                    }}
                    options={SLOT_OPTIONS}
                  />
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

            {story.roles.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 p-5 text-center text-xs text-zinc-500">
                  No cast members yet. Add roles above or write a scene and scan it!
                </div>
              ) : (
                story.roles.map((role) =>
                  editingRoleId === role.id ? (
                    <form
                      key={role.id}
                      onSubmit={handleSaveRoleEdit}
                      className="space-y-2 rounded-xl border border-violet-400/50 bg-[#0b0b12] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-violet-200">Edit Role</span>
                        <button
                          type="button"
                          onClick={() => setEditingRoleId(null)}
                          className="text-zinc-500 hover:text-white"
                          aria-label="Cancel edit"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <input
                        required
                        value={editRoleCharName}
                        onChange={(e) => setEditRoleCharName(e.target.value)}
                        placeholder="Character Name"
                        className="w-full rounded-lg border border-white/10 bg-[#12121c] px-2.5 py-1.5 text-xs text-white outline-none focus:border-violet-400"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <CosmicSelect
                          size="xs"
                          ariaLabel="Edit Role Slot"
                          value={editRoleSlot}
                          onChange={(val) => setEditRoleSlot(val as RoleSlotType)}
                          options={SLOT_OPTIONS}
                        />
                        <input
                          value={editRoleLabel}
                          onChange={(e) => setEditRoleLabel(e.target.value)}
                          placeholder="Role Label"
                          className="rounded-lg border border-white/10 bg-[#12121c] px-2 py-1.5 text-xs text-white outline-none focus:border-violet-400"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={editRoleDesc}
                        onChange={(e) => setEditRoleDesc(e.target.value)}
                        placeholder="Role in the plot..."
                        className="w-full rounded-lg border border-white/10 bg-[#12121c] px-2.5 py-1.5 text-xs text-white outline-none focus:border-violet-400"
                      />
                      <input
                        value={editRolePersonality}
                        onChange={(e) => setEditRolePersonality(e.target.value)}
                        placeholder="Default personality (if not recast)"
                        className="w-full rounded-lg border border-white/10 bg-[#12121c] px-2.5 py-1.5 text-xs text-white outline-none focus:border-violet-400"
                      />
                      <label className="flex items-center gap-2 text-[11px] text-zinc-300">
                        <input
                          type="checkbox"
                          checked={editRoleRecastable}
                          onChange={(e) => setEditRoleRecastable(e.target.checked)}
                          className="accent-amber-400"
                        />
                        Allow readers to recast
                      </label>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingRoleId(null)}
                          className="rounded-lg px-2.5 py-1 text-xs text-zinc-400 hover:text-white"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingRole}
                          className="rounded-lg bg-violet-600 px-3 py-1 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                        >
                          {savingRole ? "Saving..." : "Save"}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div
                      key={role.id}
                      className="rounded-xl border border-white/10 bg-[#0d0d16] p-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-bold text-white">{role.character_name}</span>
                          <span className="ml-1.5 rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200">
                            {role.role_name}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditRole(role)}
                            title="Edit role"
                            className="text-zinc-500 transition hover:text-violet-300"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRole(role.id)}
                            title="Delete role"
                            className="text-zinc-500 transition hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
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
                  )
                )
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
                      <CosmicSelect
                        size="xs"
                        ariaLabel="Role Slot"
                        value={r.slot_type}
                        onChange={(val) =>
                          setReviewRoles((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, slot_type: val as RoleSlotType }
                                : item
                            )
                          )
                        }
                        options={SLOT_OPTIONS}
                      />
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
