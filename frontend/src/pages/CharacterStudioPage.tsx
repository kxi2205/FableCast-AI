import {
  BookMarked,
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
    <div className="mx-auto w-full max-w-[1600px] px-4 py-7 sm:px-7">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
            {isEditing ? `Edit ${form.name || "Character"}` : "Character Creation Studio"}
          </h1>
          <p className="text-sm text-zinc-400">
            Craft expressive characters ready for 1-on-1 roleplay and interactive story recasting.
          </p>
        </div>

        {!isEditing && (
          <div className="flex items-center gap-1">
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/30 bg-[#14172e] px-3.5 py-2 text-xs font-semibold text-violet-100 transition hover:border-violet-400/65"
            >
              <Upload className="h-3.5 w-3.5 text-violet-300" />
              Import CCv2 JSON
            </button>
            <InfoTooltip
              align="right"
              text="Have a Character Card V2 (.json) file saved? Upload it here to automatically fill in your character's name, greeting, personality, backstory, and lorebook in one click."
            />
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="mt-6 flex items-center gap-6 border-b border-violet-500/20 pb-3">
        <button
          type="button"
          onClick={() => setTab("basic")}
          className={`relative pb-2 text-sm font-bold transition ${
            tab === "basic" ? "text-white" : "text-zinc-400 hover:text-zinc-100"
          }`}
        >
          1. Identity, Greeting &amp; Casting
          {tab === "basic" && (
            <span className="absolute bottom-[-13px] left-0 right-0 h-0.5 rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400 shadow-[0_0_10px_#a855f7]" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab("advanced")}
          className={`relative pb-2 text-sm font-bold transition ${
            tab === "advanced" ? "text-white" : "text-zinc-400 hover:text-zinc-100"
          }`}
        >
          2. Personality, Backstory &amp; Lorebook
          {tab === "advanced" && (
            <span className="absolute bottom-[-13px] left-0 right-0 h-0.5 rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400 shadow-[0_0_10px_#a855f7]" />
          )}
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        {tab === "basic" ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Panel 1: Identity & Avatar Preview */}
            <div className="cosmic-card space-y-4 rounded-3xl p-6">
              <h2 className="text-sm font-extrabold text-white">Character Identity &amp; Portrait</h2>
              <div className="flex items-start gap-4">
                <div className="flex shrink-0 flex-col items-center gap-2">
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
                    title="Click to upload character photo"
                    className="group relative h-20 w-20 overflow-hidden rounded-2xl border-2 border-violet-400/40 bg-[#0b0d1a] shadow-lg transition hover:border-violet-400"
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
                    className="inline-flex w-20 items-center justify-center gap-1 rounded-lg border border-violet-400/35 bg-violet-500/15 px-2 py-1 text-[10px] font-bold text-violet-200 transition hover:bg-violet-500/25 disabled:opacity-50"
                  >
                    <Upload className="h-3 w-3 shrink-0" />
                    {uploadingAvatar ? "..." : "Upload"}
                  </button>
                </div>

                <div className="flex-1 space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-300">
                      Character Name *
                    </label>
                    <input
                      required
                      maxLength={80}
                      value={form.name}
                      onChange={(e) => updateField("name", e.target.value)}
                      placeholder="e.g., Kaelen — The Shadow Mage"
                      className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-300">
                      Avatar Image URL (Optional)
                    </label>
                    <input
                      value={form.avatar_url}
                      onChange={(e) => updateField("avatar_url", e.target.value)}
                      placeholder="Or paste an image URL..."
                      className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2 text-xs text-white outline-none focus:border-violet-400"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 flex items-center text-xs font-semibold text-zinc-300">
                  Tagline (1-line Discovery Hook)
                  <InfoTooltip text="A punchy one-liner shown right under your character's name on Discover cards to grab readers' attention." />
                </label>
                <input
                  maxLength={120}
                  value={form.tagline}
                  onChange={(e) => updateField("tagline", e.target.value)}
                  placeholder="Disgraced royal tactician who never loses a wager."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="flex items-center text-xs font-semibold text-zinc-300">
                    Short Description (Public Bio)
                    <InfoTooltip text="A quick overview of who your character is and what vibe to expect. Visible to everyone on your character's profile." />
                  </label>
                  <span className="text-[11px] text-zinc-500">
                    {form.short_description.length} / 1000
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={form.short_description}
                  onChange={(e) => updateField("short_description", e.target.value)}
                  placeholder="What users see on the character card and profile page."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400"
                />
              </div>
            </div>

            {/* Panel 2: Greeting & Alternate Openings */}
            <div className="cosmic-card space-y-4 rounded-3xl p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center text-sm font-extrabold text-white">
                  Greeting Message *
                  <InfoTooltip text="The very first line your character says when a new chat opens. This teaches the AI your character's tone and pacing! Use {{user}} to auto-insert the player's name and {{char}} for this character's name." />
                </h2>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateField("greeting", `${form.greeting}{{user}}`)}
                    className="rounded-lg border border-violet-400/30 bg-violet-500/15 px-2 py-0.5 text-[11px] font-mono text-violet-200 hover:bg-violet-500/25"
                  >
                    + {"{{user}}"}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateField("greeting", `${form.greeting}{{char}}`)}
                    className="rounded-lg border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-mono text-amber-200 hover:bg-amber-500/25"
                  >
                    + {"{{char}}"}
                  </button>
                </div>
              </div>
              <textarea
                required
                rows={5}
                maxLength={4096}
                value={form.greeting}
                onChange={(e) => updateField("greeting", e.target.value)}
                placeholder='Drop {{user}} straight into a scene! e.g. "Close the door behind you, {{user}}—and tell me nobody followed you here."'
                className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400"
              />
              <div className="flex items-center justify-between text-[11px] text-zinc-500">
                <span>Anchors voice, tone, and pacing</span>
                <span>{form.greeting.length} / 4096 chars</span>
              </div>

              <div className="space-y-2 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between">
                  <label className="flex items-center text-xs font-semibold text-zinc-300">
                    Alternate Greetings ({form.alternate_greetings.length}/6)
                    <InfoTooltip text="Optional extra opening scenes! Players can swipe left/right on your character's profile to pick which starting situation they want to jump into." />
                  </label>
                  <button
                    type="button"
                    onClick={addAltGreeting}
                    disabled={form.alternate_greetings.length >= 6}
                    className="inline-flex items-center gap-1 rounded-lg border border-violet-400/25 bg-white/5 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:bg-white/10 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Opening
                  </button>
                </div>
                {form.alternate_greetings.map((alt, idx) => (
                  <div key={idx} className="flex gap-2">
                    <textarea
                      rows={2}
                      value={alt}
                      onChange={(e) => updateAltGreeting(idx, e.target.value)}
                      placeholder={`Alternate opening #${idx + 1}...`}
                      className="flex-1 rounded-xl border border-violet-400/20 bg-[#0c0e1e] px-3 py-2 text-xs text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => removeAltGreeting(idx)}
                      className="self-start rounded-lg border border-white/10 p-2 text-zinc-400 hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Panel 3 & 4 Combined Bottom Row: Discovery, Visibility & Story Casting */}
            <div className="cosmic-card space-y-4 rounded-3xl p-6 lg:col-span-2">
              <h2 className="text-sm font-extrabold text-white">
                Tags, Visibility &amp; Story Casting Permissions
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    Tags (comma-separated)
                  </label>
                  <input
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="fantasy, male-lead, rival"
                    className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-400"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    Visibility
                  </label>
                  <CosmicSelect
                    value={form.visibility}
                    onChange={(val) => updateField("visibility", val as Visibility)}
                    ariaLabel="Visibility"
                    options={[
                      { value: "public", label: "Public (Discoverable)" },
                      { value: "unlisted", label: "Unlisted (Link Only)" },
                      { value: "private", label: "Private (Only Me)" },
                    ]}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    Content Rating
                  </label>
                  <CosmicSelect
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

              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-violet-400/20 bg-[#0c0e1e] p-4 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-2.5 text-xs">
                  <input
                    type="checkbox"
                    checked={form.allow_story_casting}
                    onChange={(e) => updateField("allow_story_casting", e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-amber-400"
                  />
                  <span>
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-200">
                      <Clapperboard className="h-3.5 w-3.5" />
                      Allow Story Recasting
                    </span>
                    <span className="mt-0.5 block text-zinc-400">
                      Let readers cast this bot into Male Lead, Female Lead, or Supporting story
                      roles (with automatic creator credit).
                    </span>
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs">
                  <input
                    type="checkbox"
                    checked={form.definition_public}
                    onChange={(e) => updateField("definition_public", e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-violet-500"
                  />
                  <span>
                    <span className="font-semibold text-zinc-200">Public Character Definition</span>
                    <span className="mt-0.5 block text-zinc-400">
                      Allow viewers to inspect and export your Advanced personality sheet &amp;
                      lorebook.
                    </span>
                  </span>
                </label>
              </div>
            </div>
          </div>
        ) : (
          <div className="cosmic-card space-y-5 rounded-3xl p-6">
            <div>
              <label className="mb-1.5 flex items-center text-xs font-semibold text-zinc-300">
                Personality Traits &amp; Psychology
                <InfoTooltip text="Describe how this character thinks, feels, and reacts under pressure—including strengths, flaws, morals, and pet peeves. This drives how they behave when cast into any story!" />
              </label>
              <textarea
                rows={3}
                value={form.personality_traits}
                onChange={(e) => updateField("personality_traits", e.target.value)}
                placeholder="Sarcastic, fiercely loyal, impatient with bureaucracy, hides vulnerability behind dry humor..."
                className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400"
              />
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 flex items-center text-xs font-semibold text-zinc-300">
                  Appearance
                  <InfoTooltip text="Key visual details like height, hair, eyes, scars, or signature outfits so the scene narrator describes them consistently." />
                </label>
                <textarea
                  rows={3}
                  value={form.appearance}
                  onChange={(e) => updateField("appearance", e.target.value)}
                  placeholder="Tall, silver-streaked hair, sharp slate eyes, weathered navy coat..."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400"
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center text-xs font-semibold text-zinc-300">
                  Speaking Style &amp; Quirks
                  <InfoTooltip
                    align="right"
                    text="Tell the AI HOW they talk: short & blunt, poetic, playful slang, Victorian formality, catchphrases, or nervous habits."
                  />
                </label>
                <textarea
                  rows={3}
                  value={form.speaking_style}
                  onChange={(e) => updateField("speaking_style", e.target.value)}
                  placeholder="Measured cadence, uses chess metaphors, rarely raises voice..."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 flex items-center text-xs font-semibold text-zinc-300">
                Backstory
                <InfoTooltip text="Write their history, secrets, rivals, and turning points. Saved to long-term memory so the character remembers their past even in long stories." />
              </label>
              <textarea
                rows={4}
                value={form.backstory}
                onChange={(e) => updateField("backstory", e.target.value)}
                placeholder="Key life events, secrets, loyalties, and grudges that shape how this character reacts in any story..."
                className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center text-xs font-semibold text-zinc-300">
                Default Scenario (For 1-on-1 Chats)
                <InfoTooltip text="Sets the starting time, place, and relationship when someone opens a regular 1-on-1 chat (ignored when this character is recast inside someone else's story)." />
              </label>
              <textarea
                rows={2}
                value={form.scenario}
                onChange={(e) => updateField("scenario", e.target.value)}
                placeholder="A rain-soaked harbor tavern at midnight where {{user}} seeks {{char}}'s help."
                className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center text-xs font-semibold text-zinc-300">
                Example Dialogues
                <InfoTooltip text="Optional mini sample conversations showing the AI exact phrasing. Format lines with {{user}}: and {{char}}: (separated by <START>) so the AI mirrors their true voice instead of sounding generic." />
              </label>
              <textarea
                rows={4}
                value={form.example_dialogues}
                onChange={(e) => updateField("example_dialogues", e.target.value)}
                placeholder={"<START>\n{{user}}: Can I trust you?\n{{char}}: Trust is expensive. Luckily for you, our goals match."}
                className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-violet-400"
              />
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 flex items-center text-xs font-semibold text-zinc-300">
                  Deep Character Definition (Optional Advanced)
                  <InfoTooltip text="Power-user scratchpad for detailed lore notes, relationships, or casting behavior hints (e.g., how this bot acts if cast as a villain or love interest). Beginners can safely leave this blank!" />
                </label>
                <textarea
                  rows={4}
                  value={form.character_definition}
                  onChange={(e) => updateField("character_definition", e.target.value)}
                  placeholder="Advanced shorthand, casting behavior notes, hidden motives..."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-violet-400"
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center text-xs font-semibold text-zinc-300">
                  Hard System Rules / Boundaries
                  <InfoTooltip
                    align="right"
                    text="Strict do's and don'ts the character must never break—for example: 'Never forgive betrayal easily' or 'Always stay calm and deadpan in emergencies'."
                  />
                </label>
                <textarea
                  rows={4}
                  value={form.system_rules}
                  onChange={(e) => updateField("system_rules", e.target.value)}
                  placeholder="Never break character. Keep dry humor intact even in high-stakes drama."
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400"
                />
              </div>
            </div>

            {/* Lorebook */}
            <div className="space-y-3 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
                    <BookMarked className="h-4 w-4 text-violet-300" />
                    Character Lorebook Entries
                    <InfoTooltip text="Mini encyclopedia entries for places, artifacts, magic rules, or side characters from this bot's world. Add trigger keywords (like 'crown, empire')—whenever a word comes up in chat, the AI automatically remembers the entry!" />
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Extra world facts &amp; secrets automatically recalled whenever keywords or
                    related moments come up.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addLoreEntry}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Lore Entry
                </button>
              </div>

              {form.lorebook_entries.map((entry, idx) => (
                <div
                  key={idx}
                  className="space-y-2.5 rounded-2xl border border-white/10 bg-[#0b0b12] p-4"
                >
                  <div className="flex gap-2">
                    <input
                      value={entry.title}
                      onChange={(e) => updateLoreEntry(idx, { title: e.target.value })}
                      placeholder="Entry Title (e.g., The Obsidian Crown)"
                      className="flex-1 rounded-lg border border-white/10 bg-[#12121c] px-3 py-1.5 text-xs text-white outline-none"
                    />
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
                      className="flex-1 rounded-lg border border-white/10 bg-[#12121c] px-3 py-1.5 text-xs text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => removeLoreEntry(idx)}
                      className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={entry.content}
                    onChange={(e) => updateLoreEntry(idx, { content: e.target.value })}
                    placeholder="Fact, world lore, or secret injected when triggered..."
                    className="w-full rounded-lg border border-white/10 bg-[#12121c] px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setTab(tab === "basic" ? "advanced" : "basic")}
            className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            {tab === "basic" ? "Continue to Deep Personality →" : "← Back to Basic Profile"}
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:bg-violet-500 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : isEditing ? "Save Changes" : "Publish Character Bot"}
          </button>
        </div>
      </form>
    </div>
  );
}
