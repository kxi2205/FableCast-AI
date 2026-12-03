import { Plus, Star, Trash2, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { UserPersona } from "../types";

export function PersonasPage() {
  const [personas, setPersonas] = useState<UserPersona[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isDefault, setIsDefault] = useState(true);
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError("");
    try {
      await api.createPersona({
        name: name.trim(),
        description: description.trim(),
        is_default: isDefault,
      });
      setName("");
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
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
          <Users className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-white">User Personas</h1>
          <p className="text-sm text-zinc-400">
            Save reusable roleplay identities so characters automatically recognize who{" "}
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
          className="space-y-4 rounded-2xl border border-white/10 bg-[#12121c] p-5 lg:col-span-2"
        >
          <h2 className="text-base font-bold text-white">New Persona</h2>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Persona Name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Aria of Dusk, Detective Kai"
              className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Appearance, Vibe &amp; Backstory
            </label>
            <textarea
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="A runaway royal archivist with ink-stained fingers, sharp wit, and a stolen compass."
              className="w-full rounded-xl border border-white/10 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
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
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {saving ? "Saving..." : "Save Persona"}
          </button>
        </form>

        <div className="space-y-3 lg:col-span-3">
          {loading ? (
            <div className="h-36 animate-pulse rounded-2xl bg-[#12121c]" />
          ) : personas.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#11111a] p-10 text-center">
              <p className="text-sm font-medium text-zinc-300">No personas yet.</p>
              <p className="mt-1 text-xs text-zinc-500">
                Create one on the left, or chat using your account display name.
              </p>
            </div>
          ) : (
            personas.map((p) => (
              <div
                key={p.id}
                className="flex items-start justify-between gap-4 rounded-2xl border border-white/10 bg-[#12121c] p-5"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-white">{p.name}</h3>
                    {p.is_default && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                        <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                        Default
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
                    {p.description || "No description provided."}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {!p.is_default && (
                    <button
                      type="button"
                      onClick={() => handleSetDefault(p.id)}
                      className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/5"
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
