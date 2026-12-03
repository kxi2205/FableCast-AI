import {
  BookMarked,
  Clapperboard,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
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

  const [tab, setTab] = useState<"basic" | "advanced">("basic");
  const [form, setForm] = useState<CharacterFormPayload>(EMPTY_FORM);
  const [tagsInput, setTagsInput] = useState("");
  const [loading, setLoading] = useState(isEditing);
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
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="h-96 animate-pulse rounded-3xl bg-[#12121c]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-white">
            {isEditing ? `Edit ${form.name || "Character"}` : "Character Studio"}
          </h1>
          <p className="text-sm text-zinc-400">
            Craft a bot using industry-standard fields (Character.ai + CCv2) ready for 1-on-1 chat
            and story recasting.
          </p>
        </div>

        {!isEditing && (
          <div>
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/10"
            >
              <Upload className="h-3.5 w-3.5 text-violet-300" />
              Import CCv2 JSON
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="mt-6 flex items-center gap-2 border-b border-white/10 pb-3">
        <button
          type="button"
          onClick={() => setTab("basic")}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === "basic"
              ? "bg-violet-600 text-white"
              : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100"
          }`}
        >
          1. Basic Profile &amp; Greeting
        </button>
        <button
          type="button"
          onClick={() => setTab("advanced")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === "advanced"
              ? "bg-violet-600 text-white"
              : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100"
          }`}
        >
          <Sparkles className="h-4 w-4" />
          2. Deep Personality, Voice &amp; Lorebook
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        {tab === "basic" ? (
          <div className="space-y-5 rounded-3xl border border-white/10 bg-[#12121c] p-6">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Character Name *
                </label>
                <input
                  required
                  maxLength={80}
                  value={form.name}
                  onChange={(e) => updateField("name", e.target.value)}
                  placeholder="e.g., Caelum Vance"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Tagline (1-line Discovery Hook)
                </label>
                <input
                  maxLength={120}
                  value={form.tagline}
                  onChange={(e) => updateField("tagline", e.target.value)}
                  placeholder="Disgraced royal tactician who never loses a wager."
                  className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Avatar Image URL (optional — auto-generates if blank)
              </label>
              <input
                value={form.avatar_url}
                onChange={(e) => updateField("avatar_url", e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Short Description (Public Bio)
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={form.short_description}
                onChange={(e) => updateField("short_description", e.target.value)}
                placeholder="What users see on the character card and profile page."
                className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold text-zinc-300">
                  Greeting / First Message *{" "}
                  <span className="font-normal text-zinc-500">(sets voice &amp; tone)</span>
                </label>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateField("greeting", `${form.greeting}{{user}}`)}
                    className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-mono text-violet-200 hover:bg-white/15"
                  >
                    + {"{{user}}"}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateField("greeting", `${form.greeting}{{char}}`)}
                    className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-mono text-amber-200 hover:bg-white/15"
                  >
                    + {"{{char}}"}
                  </button>
                </div>
              </div>
              <textarea
                required
                rows={4}
                maxLength={4096}
                value={form.greeting}
                onChange={(e) => updateField("greeting", e.target.value)}
                placeholder='Drop {{user}} straight into a scene! e.g. "Close the door behind you, {{user}}—and tell me nobody followed you here."'
                className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
              />
            </div>

            {/* Alternate Greetings */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-zinc-300">
                  Alternate Greetings (Swipeable Opening Scenarios)
                </label>
                <button
                  type="button"
                  onClick={addAltGreeting}
                  disabled={form.alternate_greetings.length >= 6}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-white/10 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Alternate
                </button>
              </div>
              {form.alternate_greetings.map((alt, idx) => (
                <div key={idx} className="flex gap-2">
                  <textarea
                    rows={2}
                    value={alt}
                    onChange={(e) => updateAltGreeting(idx, e.target.value)}
                    placeholder={`Alternate opening #${idx + 1}...`}
                    className="flex-1 rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-500"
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

            {/* Tags, Visibility, Content Rating, Story Casting */}
            <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Tags (comma-separated)
                </label>
                <input
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="fantasy, male-lead, rival"
                  className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Visibility
                </label>
                <select
                  value={form.visibility}
                  onChange={(e) => updateField("visibility", e.target.value as Visibility)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3 py-2 text-sm text-white outline-none focus:border-violet-500"
                >
                  <option value="public">Public (Discoverable)</option>
                  <option value="unlisted">Unlisted (Link Only)</option>
                  <option value="private">Private (Only Me)</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Content Rating
                </label>
                <select
                  value={form.content_rating}
                  onChange={(e) => updateField("content_rating", e.target.value as ContentRating)}
                  className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3 py-2 text-sm text-white outline-none focus:border-violet-500"
                >
                  <option value="everyone">Everyone</option>
                  <option value="teen">Teen (13+)</option>
                  <option value="mature">Mature (18+)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-white/10 bg-[#0d0d16] p-4 sm:grid-cols-2">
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
                    Let readers cast this bot into Male Lead, Female Lead, or Supporting story roles
                    (with creator credit).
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
                    Allow viewers to inspect and export your Advanced personality sheet &amp; lorebook.
                  </span>
                </span>
              </label>
            </div>
          </div>
        ) : (
          <div className="space-y-5 rounded-3xl border border-white/10 bg-[#12121c] p-6">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Personality Traits &amp; Psychology
              </label>
              <textarea
                rows={3}
                value={form.personality_traits}
                onChange={(e) => updateField("personality_traits", e.target.value)}
                placeholder="Sarcastic, fiercely loyal, impatient with bureaucracy, hides vulnerability behind dry humor..."
                className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
              />
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Appearance
                </label>
                <textarea
                  rows={3}
                  value={form.appearance}
                  onChange={(e) => updateField("appearance", e.target.value)}
                  placeholder="Tall, silver-streaked hair, sharp slate eyes, weathered navy coat..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Speaking Style &amp; Quirks
                </label>
                <textarea
                  rows={3}
                  value={form.speaking_style}
                  onChange={(e) => updateField("speaking_style", e.target.value)}
                  placeholder="Measured cadence, uses chess metaphors, rarely raises voice..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Backstory (Indexed for RAG Memory &amp; Story Adaptation)
              </label>
              <textarea
                rows={4}
                value={form.backstory}
                onChange={(e) => updateField("backstory", e.target.value)}
                placeholder="Key life events, secrets, loyalties, and grudges that shape how this character reacts in any story..."
                className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Default Scenario (For 1-on-1 Chats)
              </label>
              <textarea
                rows={2}
                value={form.scenario}
                onChange={(e) => updateField("scenario", e.target.value)}
                placeholder="A rain-soaked harbor tavern at midnight where {{user}} seeks {{char}}'s help."
                className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Example Dialogues (Locks in Authentic Voice)
              </label>
              <textarea
                rows={4}
                value={form.example_dialogues}
                onChange={(e) => updateField("example_dialogues", e.target.value)}
                placeholder={"<START>\n{{user}}: Can I trust you?\n{{char}}: Trust is expensive. Luckily for you, our goals match."}
                className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-violet-500"
              />
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Deep Character Definition (CCv2 Manual)
                </label>
                <textarea
                  rows={4}
                  value={form.character_definition}
                  onChange={(e) => updateField("character_definition", e.target.value)}
                  placeholder="Advanced shorthand, casting behavior notes, hidden motives..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Hard System Rules / Boundaries
                </label>
                <textarea
                  rows={4}
                  value={form.system_rules}
                  onChange={(e) => updateField("system_rules", e.target.value)}
                  placeholder="Never break character. Keep dry humor intact even in high-stakes drama."
                  className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
                />
              </div>
            </div>

            {/* Lorebook */}
            <div className="space-y-3 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-white">
                    <BookMarked className="h-4 w-4 text-violet-300" />
                    Character Lorebook Entries
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Triggered automatically when keywords appear in chat (and indexed by RAG in Phase 3).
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
