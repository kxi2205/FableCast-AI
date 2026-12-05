import { Camera, Plus, Star, Trash2, Upload, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import type { UserPersona } from "../types";

function fallbackPersonaAvatar(name: string) {
  return `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(name || "Persona")}&backgroundColor=312e81`;
}

export function PersonasPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [personas, setPersonas] = useState<UserPersona[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [description, setDescription] = useState("");
  const [isDefault, setIsDefault] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      setPersonas(await api.listPersonas());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const res = await api.uploadImage(file);
      setAvatarUrl(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload image.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleReplaceExistingAvatar = async (
    personaId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const res = await api.uploadImage(file);
      await api.updatePersona(personaId, { avatar_url: res.url });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update persona photo.");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError("");
    try {
      await api.createPersona({
        name: name.trim(),
        avatar_url: avatarUrl.trim(),
        description: description.trim(),
        is_default: isDefault,
      });
      setName("");
      setAvatarUrl("");
      setDescription("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save persona.");
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (id: string) => {
    await api.updatePersona(id, { is_default: true });
    await load();
  };

  const handleDelete = async (id: string) => {
    await api.deletePersona(id);
    await load();
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-400/30 bg-violet-500/15 text-violet-300">
          <Users className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-white">User Personas</h1>
          <p className="text-sm text-zinc-400">
            Save reusable roleplay identities with portraits so characters recognize who{" "}
            <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs text-violet-200">
              {"{{user}}"}
            </code>{" "}
            is across chats and stories.
          </p>
        </div>
      </div>

      <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <form
          onSubmit={handleCreate}
          className="cosmic-card space-y-4 rounded-3xl p-5 lg:col-span-2"
        >
          <h2 className="text-base font-extrabold text-white">New Persona</h2>

          {/* Persona Portrait Picker (Upload or URL) */}
          <div className="flex items-center gap-4">
            <img
              src={avatarUrl || fallbackPersonaAvatar(name)}
              alt="Persona preview"
              className="h-16 w-16 shrink-0 rounded-2xl border-2 border-violet-400/40 bg-[#0b0d1a] object-cover shadow-md"
            />
            <div className="min-w-0 flex-1 space-y-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleUploadImage}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/35 bg-violet-500/15 px-3 py-1.5 text-xs font-bold text-violet-100 transition hover:bg-violet-500/25 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading ? "Uploading..." : "Upload Portrait"}
              </button>
              <input
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="Or paste image URL (optional)"
                className="w-full rounded-lg border border-violet-400/20 bg-[#0c0e1e] px-2.5 py-1.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-violet-400"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Persona Name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Aria of Dusk, Detective Kai"
              className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Appearance, Vibe &amp; Backstory
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="A runaway royal archivist with ink-stained fingers, sharp wit, and a stolen compass."
              className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-400"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="h-4 w-4 rounded accent-violet-500"
            />
            Set as my default persona for new chats
          </label>

          {error && <p className="text-xs text-rose-300">{error}</p>}

          <button
            type="submit"
            disabled={saving || uploading}
            className="cosmic-glow-btn inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {saving ? "Saving..." : "Save Persona"}
          </button>
        </form>

        <div className="space-y-3 lg:col-span-3">
          {loading ? (
            <div className="h-36 animate-pulse rounded-3xl bg-[#14172e]/70" />
          ) : personas.length === 0 ? (
            <div className="cosmic-card rounded-3xl p-10 text-center">
              <p className="text-sm font-bold text-zinc-200">No personas yet.</p>
              <p className="mt-1 text-xs text-zinc-400">
                Create one on the left with a custom portrait, or chat using your account display
                name.
              </p>
            </div>
          ) : (
            personas.map((p) => (
              <div
                key={p.id}
                className="cosmic-card flex items-start justify-between gap-4 rounded-2xl p-5"
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <label
                    title="Click to change persona portrait"
                    className="group relative h-14 w-14 shrink-0 cursor-pointer overflow-hidden rounded-2xl border border-violet-400/35 bg-[#0b0d1a]"
                  >
                    <img
                      src={p.avatar_url || fallbackPersonaAvatar(p.name)}
                      alt={p.name}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition group-hover:opacity-100">
                      <Camera className="h-4 w-4 text-white" />
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => handleReplaceExistingAvatar(p.id, e)}
                      className="hidden"
                    />
                  </label>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-white">{p.name}</h3>
                      {p.is_default && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                          <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                          Default
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">
                      {p.description || "No description provided."}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {!p.is_default && (
                    <button
                      type="button"
                      onClick={() => handleSetDefault(p.id)}
                      className="rounded-lg border border-violet-400/25 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
                    >
                      Set Default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(p.id)}
                    className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
