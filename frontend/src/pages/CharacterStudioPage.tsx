import {
  BookMarked,
  ChevronDown,
  Clapperboard,
  Plus,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CosmicSelect } from "../components/CosmicSelect";
import { InfoTooltip } from "../components/InfoTooltip";
import { api } from "../lib/api";
import type { CharacterFormPayload, ContentRating, LorebookEntry, Visibility } from "../types";

const EMPTY_FORM: CharacterFormPayload = {
  name: "",
  tagline: "",
  avatar_url: "",
  short_description: "",
  greeting: "",
  alternate_greetings: [],
  personality_traits: "",
  backstory: "",
  appearance: "",
  scenario: "",
  speaking_style: "",
  example_dialogues: "",
  character_definition: "",
  system_rules: "",
  lorebook_entries: [],
  tags: [],
  content_rating: "everyone",
  visibility: "public",
  definition_public: false,
  allow_story_casting: true,
};

export function CharacterStudioPage() {
  const { id } = useParams<{ id?: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<"basic" | "advanced">("basic");
  const [showPowerFields, setShowPowerFields] = useState(false);
  const [form, setForm] = useState<CharacterFormPayload>(EMPTY_FORM);
  const [tagsInput, setTagsInput] = useState("");
  const [loading, setLoading] = useState(isEditing);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api
      .getCharacter(id)
      .then((bot) => {
        setForm({
          name: bot.name,
          tagline: bot.tagline,
          avatar_url: bot.avatar_url,
          short_description: bot.short_description,
          greeting: bot.greeting,
          alternate_greetings: bot.alternate_greetings || [],
          personality_traits: bot.personality_traits || "",
          backstory: bot.backstory || "",
          appearance: bot.appearance || "",
          scenario: bot.scenario || "",
          speaking_style: bot.speaking_style || "",
          example_dialogues: bot.example_dialogues || "",
          character_definition: bot.character_definition || "",
          system_rules: bot.system_rules || "",
          lorebook_entries: bot.lorebook_entries || [],
          tags: bot.tags || [],
          content_rating: bot.content_rating,
          visibility: bot.visibility,
          definition_public: bot.definition_public,
          allow_story_casting: bot.allow_story_casting,
        });
        setTagsInput((bot.tags || []).join(", "));
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load character."))
      .finally(() => setLoading(false));
  }, [id]);

  const updateField = <K extends keyof CharacterFormPayload>(
    key: K,
    value: CharacterFormPayload[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setError("");
    try {
      const res = await api.uploadImage(file);
      updateField("avatar_url", res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload character portrait.");
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  };

  const handleImportCCv2 = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const created = await api.importCCv2(parsed, "private");
      navigate(`/studio/edit/${created.id}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to import Character Card V2 JSON file."
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const payload: CharacterFormPayload = {
        ...form,
        tags: tagsInput
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      };
      const saved = isEditing && id
        ? await api.updateCharacter(id, payload)
        : await api.createCharacter(payload);
      navigate(`/characters/${saved.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save character.");
    } finally {
      setSaving(false);
    }
  };

  const addAltGreeting = () => {
    if (form.alternate_greetings.length >= 6) return;
    updateField("alternate_greetings", [...form.alternate_greetings, ""]);
  };

  const updateAltGreeting = (idx: number, val: string) => {
    const next = [...form.alternate_greetings];
    next[idx] = val;
    updateField("alternate_greetings", next);
  };

  const removeAltGreeting = (idx: number) => {
    updateField(
      "alternate_greetings",
      form.alternate_greetings.filter((_, i) => i !== idx)
    );
  };

  const addLoreEntry = () => {
    const next: LorebookEntry[] = [
      ...form.lorebook_entries,
      { title: "", keywords: [], content: "" },
    ];
    updateField("lorebook_entries", next);
  };

  const updateLoreEntry = (idx: number, patch: Partial<LorebookEntry>) => {
    const next = form.lorebook_entries.map((entry, i) =>
      i === idx ? { ...entry, ...patch } : entry
    );
    updateField("lorebook_entries", next);
  };

  const removeLoreEntry = (idx: number) => {
    updateField(
      "lorebook_entries",
      form.lorebook_entries.filter((_, i) => i !== idx)
    );
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1600px] px-4 py-12 sm:px-7">
        <div className="h-96 animate-pulse rounded-3xl bg-[#12121c]" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] px-3 py-3 sm:px-7 sm:py-7">
      <div className="flex items-center justify-between gap-2 sm:gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-extrabold text-white sm:text-3xl">
            <span className="sm:hidden">
              {isEditing ? `Edit ${form.name || "Bot"}` : "Create Bot"}
            </span>
            <span className="hidden sm:inline">
              {isEditing ? `Edit ${form.name || "Character"}` : "Character Creation Studio"}
            </span>
          </h1>
          <p className="hidden text-sm text-zinc-400 sm:block">
            Craft expressive characters ready for 1-on-1 roleplay and interactive story recasting.
          </p>
        </div>

        {!isEditing && (
          <div className="flex shrink-0 items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportCCv2}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Import Character Card V2 (.json)"
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/30 bg-[#14172e] px-2.5 py-1.5 text-[11px] font-semibold text-violet-100 transition hover:border-violet-400/65 sm:px-3.5 sm:py-2 sm:text-xs"
            >
              <Upload className="h-3.5 w-3.5 text-violet-300" />
              <span className="sm:hidden">CCv2</span>
              <span className="hidden sm:inline">Import CCv2 JSON</span>
            </button>
            <InfoTooltip
              align="right"
              text="Have a Character Card V2 (.json) file saved? Upload it here to automatically fill in your character's name, greeting, personality, backstory, and lorebook in one click."
            />
          </div>
        )}
      </div>

      {/* Tabs — clean single row on mobile */}
      <div className="no-scrollbar mt-3.5 flex items-center gap-5 overflow-x-auto overflow-y-hidden border-b border-violet-500/20 sm:mt-6 sm:gap-6">
        <button
          type="button"
          onClick={() => setTab("basic")}
          className={`relative shrink-0 pb-2.5 text-xs font-bold transition sm:pb-3 sm:text-sm ${
            tab === "basic" ? "text-white" : "text-zinc-400 hover:text-zinc-100"
          }`}
        >
          <span className="sm:hidden">1. Basic &amp; Casting</span>
          <span className="hidden sm:inline">1. Identity, Greeting &amp; Casting</span>
          {tab === "basic" && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab("advanced")}
          className={`relative shrink-0 pb-2.5 text-xs font-bold transition sm:pb-3 sm:text-sm ${
            tab === "advanced" ? "text-white" : "text-zinc-400 hover:text-zinc-100"
          }`}
        >
          <span className="sm:hidden">2. Personality &amp; Lore</span>
          <span className="hidden sm:inline">2. Personality, Backstory &amp; Lorebook</span>
          {tab === "advanced" && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400" />
          )}
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4 sm:mt-6 sm:space-y-6">
        {tab === "basic" ? (
          <div className="grid grid-cols-1 gap-3.5 sm:gap-5 lg:grid-cols-2">
            {/* Panel 1: Identity & Avatar Preview */}
            <div className="cosmic-card space-y-3 rounded-2xl p-3.5 sm:space-y-4 sm:rounded-3xl sm:p-6">
              <h2 className="text-xs font-extrabold text-white sm:text-sm">
                Character Identity &amp; Portrait
              </h2>
              <div className="flex items-start gap-3 sm:gap-4">
                <div className="flex shrink-0 flex-col items-center gap-1.5 sm:gap-2">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleUploadAvatar}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    title="Upload character photo"
                    className="group relative h-16 w-16 overflow-hidden rounded-xl border-2 border-violet-400/40 bg-[#0b0d1a] shadow-lg transition hover:border-violet-400 sm:h-20 sm:w-20 sm:rounded-2xl"
                  >
                    <img
                      src={
                        form.avatar_url ||
                        `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(
                          form.name || "Fablecast"
                        )}&backgroundColor=1e1b4b`
                      }
                      alt="Preview"
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition group-hover:opacity-100">
                      <Upload className="h-4 w-4 text-white" />
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    title="Upload portrait"
                    className="inline-flex w-16 items-center justify-center gap-1 rounded-lg border border-violet-400/35 bg-violet-500/15 px-1.5 py-1 text-[10px] font-bold text-violet-200 transition hover:bg-violet-500/25 disabled:opacity-50 sm:w-20 sm:px-2"
                  >
                    <Upload className="h-3 w-3 shrink-0" />
                    {uploadingAvatar ? "..." : "Upload"}
                  </button>
                </div>

                <div className="min-w-0 flex-1 space-y-2 sm:space-y-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:text-xs">
                      Character Name *
                    </label>
                    <input
                      required
                      maxLength={80}
                      value={form.name}
                      onChange={(e) => updateField("name", e.target.value)}
                      placeholder="e.g., Kaelen — The Shadow Mage"
                      className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-400 sm:px-3.5 sm:py-2 sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:text-xs">
                      Avatar URL (Optional)
                    </label>
                    <input
                      value={form.avatar_url}
                      onChange={(e) => updateField("avatar_url", e.target.value)}
                      placeholder="Or paste an image URL..."
                      className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-400 sm:px-3.5 sm:py-2"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 flex items-center text-[11px] font-semibold text-zinc-300 sm:text-xs">
                  Tagline (1-line Hook)
                  <InfoTooltip text="A punchy one-liner shown right under your character's name on Discover cards to grab readers' attention." />
                </label>
                <input
                  maxLength={120}
                  value={form.tagline}
                  onChange={(e) => updateField("tagline", e.target.value)}
                  placeholder="Disgraced royal tactician who never loses a wager."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-400 sm:px-3.5 sm:py-2.5 sm:text-sm"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="flex items-center text-[11px] font-semibold text-zinc-300 sm:text-xs">
                    Short Description
                    <InfoTooltip text="A quick overview of who your character is and what vibe to expect. Visible to everyone on your character's profile." />
                  </label>
                  <span className="text-[10px] text-zinc-500 sm:text-[11px]">
                    {form.short_description.length}/1000
                  </span>
                </div>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={form.short_description}
                  onChange={(e) => updateField("short_description", e.target.value)}
                  placeholder="What users see on the character card and profile page."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-xs text-white outline-none focus:border-violet-400 sm:min-h-[82px] sm:px-3.5 sm:py-2.5 sm:text-sm"
                />
              </div>
            </div>

            {/* Panel 2: Greeting & Alternate Openings */}
            <div className="cosmic-card space-y-3 rounded-2xl p-3.5 sm:space-y-4 sm:rounded-3xl sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center text-xs font-extrabold text-white sm:text-sm">
                  Greeting Message *
                  <InfoTooltip text="The very first line your character says when a new chat opens. This teaches the AI your character's tone and pacing! Use {{user}} to auto-insert the player's name and {{char}} for this character's name." />
                </h2>
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    onClick={() => updateField("greeting", `${form.greeting}{{user}}`)}
                    title="Insert player's name placeholder"
                    className="rounded-lg border border-violet-400/30 bg-violet-500/15 px-1.5 py-0.5 font-mono text-[10px] text-violet-200 hover:bg-violet-500/25 sm:px-2 sm:text-[11px]"
                  >
                    +{"{{user}}"}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateField("greeting", `${form.greeting}{{char}}`)}
                    title="Insert character's name placeholder"
                    className="rounded-lg border border-amber-400/30 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-200 hover:bg-amber-500/25 sm:px-2 sm:text-[11px]"
                  >
                    +{"{{char}}"}
                  </button>
                </div>
              </div>
              <textarea
                required
                rows={3}
                maxLength={4096}
                value={form.greeting}
                onChange={(e) => updateField("greeting", e.target.value)}
                placeholder='Drop {{user}} straight into a scene! e.g. "Close the door behind you, {{user}}—and tell me nobody followed you here."'
                className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-xs text-white outline-none focus:border-violet-400 sm:min-h-[124px] sm:px-3.5 sm:py-2.5 sm:text-sm"
              />
              <div className="flex items-center justify-between text-[10px] text-zinc-500 sm:text-[11px]">
                <span>Anchors voice, tone &amp; pacing</span>
                <span>{form.greeting.length}/4096</span>
              </div>

              <div className="space-y-2 border-t border-white/10 pt-2.5 sm:pt-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center text-[11px] font-semibold text-zinc-300 sm:text-xs">
                    Alternate Greetings ({form.alternate_greetings.length}/6)
                    <InfoTooltip text="Optional extra opening scenes! Players can swipe left/right on your character's profile to pick which starting situation they want to jump into." />
                  </label>
                  <button
                    type="button"
                    onClick={addAltGreeting}
                    disabled={form.alternate_greetings.length >= 6}
                    title="Add alternate greeting"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-violet-400/25 bg-white/5 px-2 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-white/10 disabled:opacity-40 sm:px-2.5 sm:text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span className="sm:hidden">Add</span>
                    <span className="hidden sm:inline">Add Opening</span>
                  </button>
                </div>
                {form.alternate_greetings.map((alt, idx) => (
                  <div key={idx} className="flex gap-1.5 sm:gap-2">
                    <textarea
                      rows={2}
                      value={alt}
                      onChange={(e) => updateAltGreeting(idx, e.target.value)}
                      placeholder={`Alternate opening #${idx + 1}...`}
                      className="flex-1 rounded-xl border border-violet-400/20 bg-[#0c0e1e] px-3 py-1.5 text-xs text-white outline-none sm:py-2"
                    />
                    <button
                      type="button"
                      onClick={() => removeAltGreeting(idx)}
                      title="Remove alternate opening"
                      className="self-start rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-rose-300 sm:p-2"
                    >
                      <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Panel 3: Discovery, Visibility & Story Casting */}
            <div className="cosmic-card space-y-3 rounded-2xl p-3.5 sm:space-y-4 sm:rounded-3xl sm:p-6 lg:col-span-2">
              <h2 className="text-xs font-extrabold text-white sm:text-sm">
                Tags, Visibility &amp; Casting
              </h2>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
                <div className="col-span-2 sm:col-span-1">
                  <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                    Tags (comma-separated)
                  </label>
                  <input
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="fantasy, male-lead, rival"
                    className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-400 sm:px-3.5 sm:py-2 sm:text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                    Visibility
                  </label>
                  <CosmicSelect
                    size="sm"
                    value={form.visibility}
                    onChange={(val) => updateField("visibility", val as Visibility)}
                    ariaLabel="Visibility"
                    options={[
                      { value: "public", label: "Public" },
                      { value: "unlisted", label: "Unlisted" },
                      { value: "private", label: "Private" },
                    ]}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                    Content Rating
                  </label>
                  <CosmicSelect
                    size="sm"
                    value={form.content_rating}
                    onChange={(val) => updateField("content_rating", val as ContentRating)}
                    ariaLabel="Content Rating"
                    options={[
                      { value: "everyone", label: "Everyone" },
                      { value: "teen", label: "Teen (13+)" },
                      { value: "mature", label: "Mature (18+)" },
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-violet-400/20 bg-[#0c0e1e] p-3 sm:grid-cols-2 sm:gap-3 sm:rounded-2xl sm:p-4">
                <label className="flex cursor-pointer items-start gap-2 text-[11px] sm:gap-2.5 sm:text-xs">
                  <input
                    type="checkbox"
                    checked={form.allow_story_casting}
                    onChange={(e) => updateField("allow_story_casting", e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 rounded accent-amber-400 sm:h-4 sm:w-4"
                  />
                  <span>
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-200">
                      <Clapperboard className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                      Allow Story Recasting
                    </span>
                    <span className="mt-0.5 block text-zinc-400">
                      Let readers cast this bot into story roles with creator credit.
                    </span>
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2 text-[11px] sm:gap-2.5 sm:text-xs">
                  <input
                    type="checkbox"
                    checked={form.definition_public}
                    onChange={(e) => updateField("definition_public", e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 rounded accent-violet-500 sm:h-4 sm:w-4"
                  />
                  <span>
                    <span className="font-semibold text-zinc-200">Public Character Definition</span>
                    <span className="mt-0.5 block text-zinc-400">
                      Let viewers inspect &amp; export your personality sheet &amp; lorebook.
                    </span>
                  </span>
                </label>
              </div>
            </div>
          </div>
        ) : (
          <div className="cosmic-card space-y-3.5 rounded-2xl p-3.5 sm:space-y-5 sm:rounded-3xl sm:p-6">
            <div>
              <label className="mb-1 flex items-center text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                Personality Traits &amp; Psychology
                <InfoTooltip text="Describe how this character thinks, feels, and reacts under pressure—including strengths, flaws, morals, and pet peeves. This drives how they behave when cast into any story!" />
              </label>
              <textarea
                rows={2}
                value={form.personality_traits}
                onChange={(e) => updateField("personality_traits", e.target.value)}
                placeholder="Sarcastic, fiercely loyal, hides vulnerability behind dry humor..."
                className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-xs text-white outline-none focus:border-violet-400 sm:min-h-[82px] sm:px-3.5 sm:py-2.5 sm:text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5">
              <div>
                <label className="mb-1 flex items-center text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                  Appearance
                  <InfoTooltip text="Key visual details like height, hair, eyes, scars, or signature outfits so the scene narrator describes them consistently." />
                </label>
                <textarea
                  rows={2}
                  value={form.appearance}
                  onChange={(e) => updateField("appearance", e.target.value)}
                  placeholder="Tall, silver-streaked hair, sharp slate eyes, weathered navy coat..."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-xs text-white outline-none focus:border-violet-400 sm:min-h-[82px] sm:px-3.5 sm:py-2.5 sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                  Speaking Style &amp; Quirks
                  <InfoTooltip
                    align="right"
                    text="Tell the AI HOW they talk: short & blunt, poetic, playful slang, Victorian formality, catchphrases, or nervous habits."
                  />
                </label>
                <textarea
                  rows={2}
                  value={form.speaking_style}
                  onChange={(e) => updateField("speaking_style", e.target.value)}
                  placeholder="Measured cadence, uses chess metaphors, rarely raises voice..."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-xs text-white outline-none focus:border-violet-400 sm:min-h-[82px] sm:px-3.5 sm:py-2.5 sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 flex items-center text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                Backstory
                <InfoTooltip text="Write their history, secrets, rivals, and turning points. Saved to long-term memory so the character remembers their past even in long stories." />
              </label>
              <textarea
                rows={3}
                value={form.backstory}
                onChange={(e) => updateField("backstory", e.target.value)}
                placeholder="Key life events, secrets, loyalties, and grudges..."
                className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-xs text-white outline-none focus:border-violet-400 sm:min-h-[104px] sm:px-3.5 sm:py-2.5 sm:text-sm"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                Default Scenario (1-on-1 Chats)
                <InfoTooltip text="Sets the starting time, place, and relationship when someone opens a regular 1-on-1 chat (ignored when this character is recast inside someone else's story)." />
              </label>
              <textarea
                rows={2}
                value={form.scenario}
                onChange={(e) => updateField("scenario", e.target.value)}
                placeholder="A rain-soaked harbor tavern at midnight where {{user}} seeks {{char}}'s help."
                className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-xs text-white outline-none focus:border-violet-400 sm:px-3.5 sm:py-2.5 sm:text-sm"
              />
            </div>

            {/* Collapsible Power-User Fields on Mobile (Example Dialogues, Deep Definition, Rules) */}
            <button
              type="button"
              onClick={() => setShowPowerFields((v) => !v)}
              className="flex w-full items-center justify-between rounded-xl border border-violet-400/20 bg-[#0d1022] px-3 py-2 text-xs font-bold text-violet-200 sm:hidden"
            >
              <span>Advanced Dialogues, Definition &amp; Rules</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${showPowerFields ? "rotate-180" : ""}`}
              />
            </button>

            <div className={`${showPowerFields ? "space-y-3.5" : "hidden sm:block sm:space-y-5"}`}>
              <div>
                <label className="mb-1 flex items-center text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                  Example Dialogues
                  <InfoTooltip text="Optional mini sample conversations showing the AI exact phrasing. Format lines with {{user}}: and {{char}}: (separated by <START>) so the AI mirrors their true voice instead of sounding generic." />
                </label>
                <textarea
                  rows={3}
                  value={form.example_dialogues}
                  onChange={(e) => updateField("example_dialogues", e.target.value)}
                  placeholder={"<START>\n{{user}}: Can I trust you?\n{{char}}: Trust is expensive. Luckily for you, our goals match."}
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 font-mono text-xs text-white outline-none focus:border-violet-400 sm:min-h-[104px] sm:px-3.5 sm:py-2.5"
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-5">
                <div>
                  <label className="mb-1 flex items-center text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                    Deep Character Definition (Optional)
                    <InfoTooltip text="Power-user scratchpad for detailed lore notes, relationships, or casting behavior hints (e.g., how this bot acts if cast as a villain or love interest). Beginners can safely leave this blank!" />
                  </label>
                  <textarea
                    rows={3}
                    value={form.character_definition}
                    onChange={(e) => updateField("character_definition", e.target.value)}
                    placeholder="Advanced shorthand, casting behavior notes, hidden motives..."
                    className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 font-mono text-xs text-white outline-none focus:border-violet-400 sm:min-h-[104px] sm:px-3.5 sm:py-2.5"
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center text-[11px] font-semibold text-zinc-300 sm:mb-1.5 sm:text-xs">
                    Hard System Rules / Boundaries
                    <InfoTooltip
                      align="right"
                      text="Strict do's and don'ts the character must never break—for example: 'Never forgive betrayal easily' or 'Always stay calm and deadpan in emergencies'."
                    />
                  </label>
                  <textarea
                    rows={3}
                    value={form.system_rules}
                    onChange={(e) => updateField("system_rules", e.target.value)}
                    placeholder="Never break character. Keep dry humor intact even in high-stakes drama."
                    className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-2 text-xs text-white outline-none focus:border-violet-400 sm:min-h-[104px] sm:px-3.5 sm:py-2.5 sm:text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Lorebook */}
            <div className="space-y-2.5 border-t border-white/10 pt-3 sm:space-y-3 sm:pt-4">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold text-white sm:text-sm">
                    <BookMarked className="h-3.5 w-3.5 shrink-0 text-violet-300 sm:h-4 sm:w-4" />
                    <span className="truncate">Lorebook ({form.lorebook_entries.length})</span>
                    <InfoTooltip text="Mini encyclopedia entries for places, artifacts, magic rules, or side characters from this bot's world. Add trigger keywords (like 'crown, empire')—whenever a word comes up in chat, the AI automatically remembers the entry!" />
                  </h3>
                  <p className="hidden text-xs text-zinc-400 sm:block">
                    Extra world facts &amp; secrets automatically recalled whenever keywords or
                    related moments come up.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addLoreEntry}
                  title="Add lorebook entry"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-white/10 sm:px-3 sm:py-1.5 sm:text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="sm:hidden">Add</span>
                  <span className="hidden sm:inline">Add Lore Entry</span>
                </button>
              </div>

              {form.lorebook_entries.map((entry, idx) => (
                <div
                  key={idx}
                  className="space-y-2 rounded-xl border border-white/10 bg-[#0b0b12] p-3 sm:space-y-2.5 sm:rounded-2xl sm:p-4"
                >
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="flex flex-1 gap-2">
                      <input
                        value={entry.title}
                        onChange={(e) => updateLoreEntry(idx, { title: e.target.value })}
                        placeholder="Entry Title (e.g., The Obsidian Crown)"
                        className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#12121c] px-2.5 py-1.5 text-xs text-white outline-none sm:px-3"
                      />
                      <button
                        type="button"
                        onClick={() => removeLoreEntry(idx)}
                        title="Remove lore entry"
                        className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-rose-300 sm:hidden"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      value={entry.keywords.join(", ")}
                      onChange={(e) =>
                        updateLoreEntry(idx, {
                          keywords: e.target.value
                            .split(",")
                            .map((k) => k.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="Keywords (comma-separated)"
                      className="flex-1 rounded-lg border border-white/10 bg-[#12121c] px-2.5 py-1.5 text-xs text-white outline-none sm:px-3"
                    />
                    <button
                      type="button"
                      onClick={() => removeLoreEntry(idx)}
                      title="Remove lore entry"
                      className="hidden rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-rose-300 sm:inline-flex"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={entry.content}
                    onChange={(e) => updateLoreEntry(idx, { content: e.target.value })}
                    placeholder="Fact, world lore, or secret injected when triggered..."
                    className="w-full rounded-lg border border-white/10 bg-[#12121c] px-2.5 py-1.5 text-xs text-white outline-none sm:px-3 sm:py-2"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 sm:px-4 sm:py-3">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => setTab(tab === "basic" ? "advanced" : "basic")}
            className="inline-flex shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 sm:px-4 sm:py-2.5"
          >
            <span className="sm:hidden">
              {tab === "basic" ? "Deep Personality →" : "← Basic Info"}
            </span>
            <span className="hidden sm:inline">
              {tab === "basic" ? "Continue to Deep Personality →" : "← Back to Basic Profile"}
            </span>
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:bg-violet-500 disabled:opacity-60 sm:gap-2 sm:px-6 sm:py-2.5 sm:text-sm"
          >
            <Save className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="sm:hidden">
              {saving ? "Saving..." : isEditing ? "Save" : "Publish Bot"}
            </span>
            <span className="hidden sm:inline">
              {saving ? "Saving..." : isEditing ? "Save Changes" : "Publish Character Bot"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
