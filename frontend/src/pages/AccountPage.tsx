import {
  BookMarked,
  Camera,
  Check,
  Crown,
  Flame,
  Lock,
  LogOut,
  Plus,
  Save,
  Shield,
  ShieldAlert,
  Trash2,
  Upload,
  User as UserIcon,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CosmicSelect } from "../components/CosmicSelect";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import type { NarrativeMode, UserPersona } from "../types";

type AccountTab = "profile" | "personas" | "security";

const VALID_TABS: AccountTab[] = ["profile", "personas", "security"];

const NARRATIVE_MODES: { id: NarrativeMode; label: string; desc: string }[] = [
  {
    id: "split_scene",
    label: "Split Scene",
    desc: "Spoken dialogue bubbles separated from Plot & Scene Action cards.",
  },
  {
    id: "user_led_plot",
    label: "User-Led Plot",
    desc: "You steer the scene beats; bots stay strictly reactive in-character.",
  },
  {
    id: "classic_rp",
    label: "Classic RP",
    desc: 'Single combined bubble for actions and "dialogue".',
  },
];

function fallbackAvatar(name: string) {
  return `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(name || "User")}&backgroundColor=312e81`;
}

export function AccountPage() {
  const { user, updateProfile, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get("tab") as AccountTab | null;
  const activeTab: AccountTab = tabParam && VALID_TABS.includes(tabParam) ? tabParam : "profile";

  const selectTab = (next: AccountTab) => {
    if (next === "profile") {
      setSearchParams({});
    } else {
      setSearchParams({ tab: next });
    }
  };

  // Profile & Preferences state
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [displayName, setDisplayName] = useState(user?.display_name || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || "");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState("");
  const [profileError, setProfileError] = useState("");
  const [savingPref, setSavingPref] = useState<string | null>(null);

  // Personas state
  const personaFileRef = useRef<HTMLInputElement>(null);
  const [personas, setPersonas] = useState<UserPersona[]>([]);
  const [loadingPersonas, setLoadingPersonas] = useState(true);
  const [pName, setPName] = useState("");
  const [pAvatar, setPAvatar] = useState("");
  const [pDesc, setPDesc] = useState("");
  const [pDefault, setPDefault] = useState(true);
  const [pUploading, setPUploading] = useState(false);
  const [pSaving, setPSaving] = useState(false);
  const [pError, setPError] = useState("");
  const [showMobilePersonaForm, setShowMobilePersonaForm] = useState(false);

  // Security / Password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState("");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    if (user) {
      setDisplayName(user.display_name);
      setBio(user.bio || "");
      setAvatarUrl(user.avatar_url || "");
    }
  }, [user]);

  const loadPersonas = async () => {
    setLoadingPersonas(true);
    try {
      setPersonas(await api.listPersonas());
    } finally {
      setLoadingPersonas(false);
    }
  };

  useEffect(() => {
    void loadPersonas();
  }, []);

  if (!user) return null;

  const handleUploadProfilePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setProfileError("");
    setProfileNotice("");
    try {
      const uploaded = await api.uploadImage(file);
      await updateProfile({ avatar_url: uploaded.url });
      setAvatarUrl(uploaded.url);
      setProfileNotice("Profile picture updated.");
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Could not upload picture.");
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  };

  const handleRemoveProfilePhoto = async () => {
    setProfileError("");
    setProfileNotice("");
    try {
      await updateProfile({ avatar_url: "" });
      setAvatarUrl("");
      setProfileNotice("Profile picture reset to default.");
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Could not reset picture.");
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setProfileError("Display name cannot be empty.");
      return;
    }
    setSavingProfile(true);
    setProfileError("");
    setProfileNotice("");
    try {
      await updateProfile({
        display_name: displayName.trim(),
        bio: bio.trim(),
      });
      setProfileNotice("Profile saved.");
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleNsfw = async () => {
    setSavingPref("nsfw");
    setProfileError("");
    try {
      await updateProfile({ show_nsfw: !user.show_nsfw });
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Could not update content filter.");
    } finally {
      setSavingPref(null);
    }
  };

  const handleSelectDefaultMode = async (mode: NarrativeMode) => {
    if (user.default_narrative_mode === mode) return;
    setSavingPref("mode");
    setProfileError("");
    try {
      await updateProfile({ default_narrative_mode: mode });
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Could not save narrative mode.");
    } finally {
      setSavingPref(null);
    }
  };

  // Persona handlers
  const handleUploadPersonaPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPUploading(true);
    setPError("");
    try {
      const res = await api.uploadImage(file);
      setPAvatar(res.url);
    } catch (err) {
      setPError(err instanceof Error ? err.message : "Could not upload portrait.");
    } finally {
      setPUploading(false);
      if (personaFileRef.current) personaFileRef.current.value = "";
    }
  };

  const handleReplacePersonaPhoto = async (
    personaId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPError("");
    try {
      const res = await api.uploadImage(file);
      await api.updatePersona(personaId, { avatar_url: res.url });
      await loadPersonas();
    } catch (err) {
      setPError(err instanceof Error ? err.message : "Could not update persona photo.");
    }
  };

  const handleCreatePersona = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    setPSaving(true);
    setPError("");
    try {
      await api.createPersona({
        name: pName.trim(),
        avatar_url: pAvatar.trim(),
        description: pDesc.trim(),
        is_default: pDefault,
      });
      setPName("");
      setPAvatar("");
      setPDesc("");
      setShowMobilePersonaForm(false);
      await loadPersonas();
    } catch (err) {
      setPError(err instanceof Error ? err.message : "Could not save persona.");
    } finally {
      setPSaving(false);
    }
  };

  const handleSetDefaultPersona = async (id: string) => {
    await api.updatePersona(id, { is_default: true });
    await loadPersonas();
  };

  const handleDeletePersona = async (id: string) => {
    await api.deletePersona(id);
    await loadPersonas();
  };

  // Password change handler
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordNotice("");
    setPasswordError("");
    if (newPassword.length < 6) {
      setPasswordError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }
    setSavingPassword(true);
    try {
      const res = await api.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordNotice(res.message);
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setSavingPassword(false);
    }
  };

  const memberSince = new Date(user.created_at).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });

  const tabs: { id: AccountTab; label: string; icon: typeof UserIcon; badge?: number }[] = [
    { id: "profile", label: "Profile & Settings", icon: UserIcon },
    { id: "personas", label: "My Personas", icon: Users, badge: personas.length },
    { id: "security", label: "Security", icon: Lock },
  ];

  return (
    <div className="mx-auto w-full max-w-[1400px] px-3 py-3 sm:px-7 sm:py-7">
      {/* Top Account Identity Banner */}
      <div className="cosmic-card flex items-center justify-between gap-2.5 rounded-2xl p-3 sm:rounded-3xl sm:p-6">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={() => avatarInputRef.current?.click()}
            title="Change profile picture"
            className="group relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border-2 border-violet-400/45 bg-[#0b0d1a] sm:h-16 sm:w-16 sm:rounded-2xl"
          >
            <img
              src={avatarUrl || fallbackAvatar(user.display_name)}
              alt={user.display_name}
              className="h-full w-full object-cover"
            />
            <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition group-hover:opacity-100">
              <Camera className="h-4 w-4 text-white" />
            </span>
          </button>
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleUploadProfilePhoto}
            className="hidden"
          />

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <h1 className="truncate text-base font-extrabold text-white sm:text-2xl">
                {user.display_name}
              </h1>
              {user.plan_tier === "plus" ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/45 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  <Crown className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                  Plus
                </span>
              ) : (
                <span className="shrink-0 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                  Free
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-zinc-400 sm:text-xs">
              @{user.username} • Joined {memberSince}
            </p>
          </div>
        </div>

        <div className="hidden shrink-0 items-center gap-2 sm:flex">
          <Link
            to="/library"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            <BookMarked className="h-3.5 w-3.5 text-violet-300" />
            Library
          </Link>
          <Link
            to="/plus"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-400/20"
          >
            <Crown className="h-3.5 w-3.5" />
            {user.plan_tier === "plus" ? "Manage Plus" : "Go Plus"}
          </Link>
        </div>
      </div>

      {/* Account Tabs */}
      <div className="no-scrollbar mt-4 flex items-center gap-5 overflow-x-auto overflow-y-hidden border-b border-violet-500/15 sm:mt-6 sm:gap-7">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => selectTab(t.id)}
              className={`relative flex shrink-0 items-center gap-1.5 pb-2.5 text-xs font-bold transition sm:gap-2 sm:pb-3 sm:text-sm ${
                active ? "text-white" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Icon className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${active ? "text-violet-300" : ""}`} />
              <span>{t.label}</span>
              {typeof t.badge === "number" && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    active ? "bg-violet-500/30 text-violet-100" : "bg-white/5 text-zinc-400"
                  }`}
                >
                  {t.badge}
                </span>
              )}
              {active && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400" />
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Profile & Preferences */}
      {activeTab === "profile" && (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:mt-6 sm:gap-6 lg:grid-cols-12">
          {/* Left: Public Profile Editor */}
          <form
            onSubmit={handleSaveProfile}
            className="cosmic-card space-y-4 rounded-2xl p-4 sm:rounded-3xl sm:p-6 lg:col-span-7"
          >
            <h2 className="text-base font-extrabold text-white">Profile Details</h2>

            {/* Profile Picture Controls */}
            <div className="flex flex-wrap items-center gap-3.5 rounded-2xl border border-white/10 bg-[#0d1022] p-3.5">
              <img
                src={avatarUrl || fallbackAvatar(displayName || user.username)}
                alt={user.display_name}
                className="h-16 w-16 shrink-0 rounded-2xl border border-violet-400/35 bg-[#0b0d1a] object-cover"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-xs font-semibold text-zinc-200">Account Profile Picture</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/35 bg-violet-500/15 px-3 py-1.5 text-xs font-bold text-violet-100 hover:bg-violet-500/25 disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingAvatar ? "Uploading..." : "Upload Picture"}
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveProfilePhoto}
                      className="rounded-xl border border-white/10 px-2.5 py-1.5 text-xs text-zinc-400 hover:text-zinc-200"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500">
                  PNG, JPG, WEBP, or GIF. Shown on your chats when no persona is selected.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Display Name *
                </label>
                <input
                  required
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-400"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-400">
                  Username &amp; Email
                </label>
                <div className="rounded-xl border border-white/10 bg-[#0b0d1a] px-3.5 py-2 text-xs text-zinc-400">
                  <span className="font-semibold text-zinc-200">@{user.username}</span> •{" "}
                  {user.email}
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">About / Bio</label>
              <textarea
                rows={3}
                maxLength={1000}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell readers and bot creators what genres or roleplay vibes you love..."
                className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-violet-400"
              />
            </div>

            {profileError && <p className="text-xs text-rose-300">{profileError}</p>}
            {profileNotice && <p className="text-xs text-emerald-300">{profileNotice}</p>}

            <button
              type="submit"
              disabled={savingProfile || uploadingAvatar}
              className="cosmic-glow-btn inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {savingProfile ? "Saving..." : "Save Profile Changes"}
            </button>
          </form>

          {/* Right: Content Preferences (NSFW, Default Mode, Plan Summary) */}
          <div className="space-y-4 lg:col-span-5">
            {/* Mature / NSFW Toggle */}
            <div className="cosmic-card rounded-2xl p-4 sm:rounded-3xl sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {user.show_nsfw ? (
                      <ShieldAlert className="h-4 w-4 text-rose-400" />
                    ) : (
                      <Shield className="h-4 w-4 text-emerald-400" />
                    )}
                    <h2 className="text-sm font-extrabold text-white sm:text-base">
                      Mature / NSFW Content (18+)
                    </h2>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                    {user.show_nsfw
                      ? "Mature (18+) character bots are currently visible in Discover and the Casting Picker."
                      : "Safe mode is on. Mature (18+) rated character bots are hidden from Discover and Casting."}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={user.show_nsfw}
                  disabled={savingPref === "nsfw"}
                  onClick={handleToggleNsfw}
                  className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition ${
                    user.show_nsfw
                      ? "border-rose-400/60 bg-rose-500/80"
                      : "border-white/15 bg-[#0b0d1a]"
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      user.show_nsfw ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>
              <div className="mt-3">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    user.show_nsfw
                      ? "bg-rose-500/15 text-rose-200"
                      : "bg-emerald-500/15 text-emerald-200"
                  }`}
                >
                  {user.show_nsfw ? "18+ Enabled" : "SFW Only (Recommended)"}
                </span>
              </div>
            </div>

            {/* Default Narrative Mode */}
            <div className="cosmic-card rounded-2xl p-4 sm:rounded-3xl sm:p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-white sm:text-base">
                  Default Narrative Mode
                </h2>
                {savingPref === "mode" && (
                  <span className="text-[11px] text-violet-300">Saving...</span>
                )}
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                Pre-selected whenever you launch a new character chat or interactive story.
              </p>

              {/* Mobile: compact dropdown + 1-line description */}
              <div className="mt-3 sm:hidden">
                <CosmicSelect
                  size="sm"
                  ariaLabel="Default Narrative Mode"
                  value={user.default_narrative_mode || "split_scene"}
                  onChange={(val) => void handleSelectDefaultMode(val as NarrativeMode)}
                  options={NARRATIVE_MODES.map((m) => ({ value: m.id, label: m.label }))}
                />
                <p className="mt-1.5 text-[11px] leading-snug text-zinc-400">
                  {
                    NARRATIVE_MODES.find(
                      (m) => m.id === (user.default_narrative_mode || "split_scene")
                    )?.desc
                  }
                </p>
              </div>

              {/* Desktop: 3 option cards */}
              <div className="mt-3 hidden space-y-2 sm:block">
                {NARRATIVE_MODES.map((m) => {
                  const selected = (user.default_narrative_mode || "split_scene") === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectDefaultMode(m.id)}
                      className={`flex w-full items-start justify-between gap-2 rounded-xl border p-3 text-left transition ${
                        selected
                          ? "border-violet-400/60 bg-violet-500/15"
                          : "border-white/10 bg-[#0d1022] hover:border-white/20"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold text-white">{m.label}</p>
                        <p className="mt-0.5 text-[11px] text-zinc-400">{m.desc}</p>
                      </div>
                      {selected && <Check className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Membership & Reward Passes */}
            <div className="cosmic-card flex items-center justify-between gap-3 rounded-2xl p-4 sm:rounded-3xl sm:p-5">
              <div>
                <p className="text-xs font-bold text-white">
                  {user.plan_tier === "plus" ? "Fablecast Plus Active" : "Fablecast Free Plan"}
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-zinc-400">
                  <Flame className="h-3 w-3 text-amber-300" />
                  {user.reward_credits} Reward Pass{user.reward_credits === 1 ? "" : "es"} available
                </p>
              </div>
              <Link
                to="/plus"
                className="rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-400/25"
              >
                {user.plan_tier === "plus" ? "Manage" : "Upgrade"}
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: My Personas */}
      {activeTab === "personas" && (
        <div className="mt-3.5 space-y-3 sm:mt-6 lg:grid lg:grid-cols-5 lg:gap-6 lg:space-y-0">
          {/* Mobile Compact Header Row: Saved Personas + Collapsible + New Button */}
          <div className="flex items-center justify-between gap-2 lg:hidden">
            <p className="text-xs font-bold text-zinc-300">
              Saved Personas ({personas.length})
            </p>
            <button
              type="button"
              onClick={() => setShowMobilePersonaForm((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                showMobilePersonaForm
                  ? "border border-white/15 bg-white/5 text-zinc-200"
                  : "cosmic-glow-btn text-white"
              }`}
            >
              {showMobilePersonaForm ? (
                <>
                  <X className="h-3.5 w-3.5" />
                  Close
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" />
                  New Persona
                </>
              )}
            </button>
          </div>

          <form
            onSubmit={handleCreatePersona}
            className={`${
              showMobilePersonaForm ? "block" : "hidden lg:block"
            } cosmic-card space-y-2.5 rounded-2xl p-3.5 sm:space-y-4 sm:rounded-3xl sm:p-5 lg:col-span-2`}
          >
            <div>
              <h2 className="text-sm font-extrabold text-white sm:text-base">
                New Roleplay Persona
              </h2>
              <p className="mt-0.5 hidden text-xs text-zinc-400 sm:block">
                Characters automatically recognize your active persona as{" "}
                <code className="rounded bg-white/10 px-1 text-[11px] text-violet-200">
                  {"{{user}}"}
                </code>
                .
              </p>
            </div>

            <div className="flex items-center gap-3">
              <img
                src={pAvatar || fallbackAvatar(pName || "Persona")}
                alt="Persona preview"
                className="h-12 w-12 shrink-0 rounded-xl border-2 border-violet-400/40 bg-[#0b0d1a] object-cover sm:h-16 sm:w-16 sm:rounded-2xl"
              />
              <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2">
                <input
                  ref={personaFileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleUploadPersonaPhoto}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={pUploading}
                  onClick={() => personaFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/35 bg-violet-500/15 px-2.5 py-1 text-[11px] font-bold text-violet-100 hover:bg-violet-500/25 disabled:opacity-50 sm:px-3 sm:py-1.5 sm:text-xs"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {pUploading ? "Uploading..." : "Upload Portrait"}
                </button>
                <input
                  value={pAvatar}
                  onChange={(e) => setPAvatar(e.target.value)}
                  placeholder="Or paste image URL (optional)"
                  className="w-full rounded-lg border border-violet-400/20 bg-[#0c0e1e] px-2.5 py-1 text-[11px] text-white placeholder-zinc-500 outline-none focus:border-violet-400 sm:py-1.5 sm:text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:text-xs">
                Persona Name *
              </label>
              <input
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="e.g., Aria of Dusk, Detective Kai"
                className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-400 sm:px-3.5 sm:py-2 sm:text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-zinc-300 sm:text-xs">
                Appearance, Vibe &amp; Backstory
              </label>
              <textarea
                rows={2}
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
                placeholder="A runaway royal archivist with ink-stained fingers and sharp wit."
                className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-400 sm:px-3.5 sm:py-2 sm:text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-[11px] text-zinc-300 sm:text-xs">
              <input
                type="checkbox"
                checked={pDefault}
                onChange={(e) => setPDefault(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-violet-500 sm:h-4 sm:w-4"
              />
              Default persona for new chats
            </label>

            {pError && <p className="text-xs text-rose-300">{pError}</p>}

            <button
              type="submit"
              disabled={pSaving || pUploading}
              className="cosmic-glow-btn inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold text-white disabled:opacity-60 sm:py-2.5 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              {pSaving ? "Saving..." : "Save Persona"}
            </button>
          </form>

          <div className="space-y-2.5 sm:space-y-3 lg:col-span-3">
            {loadingPersonas ? (
              <div className="h-28 animate-pulse rounded-2xl bg-[#14172e]/70" />
            ) : personas.length === 0 ? (
              <div className="cosmic-card rounded-2xl p-6 text-center sm:rounded-3xl sm:p-10">
                <Users className="mx-auto h-6 w-6 text-violet-300 sm:h-7 sm:w-7" />
                <p className="mt-2 text-xs font-bold text-zinc-200 sm:text-sm">No personas yet</p>
                <p className="mt-1 text-[11px] text-zinc-400 sm:text-xs">
                  Tap <strong className="text-violet-200">+ New Persona</strong> to save a reusable
                  roleplay identity, or chat as your account profile.
                </p>
              </div>
            ) : (
              personas.map((p) => (
                <div
                  key={p.id}
                  className="cosmic-card flex items-start justify-between gap-2.5 rounded-xl p-3 sm:gap-4 sm:rounded-2xl sm:p-5"
                >
                  <div className="flex min-w-0 items-start gap-2.5 sm:gap-3">
                    <label
                      title="Click to change persona portrait"
                      className="group relative h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-violet-400/35 bg-[#0b0d1a] sm:h-14 sm:w-14 sm:rounded-2xl"
                    >
                      <img
                        src={p.avatar_url || fallbackAvatar(p.name)}
                        alt={p.name}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition group-hover:opacity-100">
                        <Camera className="h-3.5 w-3.5 text-white sm:h-4 sm:w-4" />
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={(e) => handleReplacePersonaPhoto(p.id, e)}
                        className="hidden"
                      />
                    </label>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <h3 className="text-xs font-extrabold text-white sm:text-base">{p.name}</h3>
                        {p.is_default && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-200 sm:gap-1 sm:px-2 sm:text-[10px]">
                            <Check className="h-2.5 w-2.5 text-amber-300 sm:h-3 sm:w-3" />
                            Default
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-zinc-300 sm:mt-1 sm:line-clamp-none sm:text-sm sm:leading-relaxed">
                        {p.description || "No description provided."}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                    {!p.is_default && (
                      <button
                        type="button"
                        onClick={() => handleSetDefaultPersona(p.id)}
                        className="rounded-lg border border-violet-400/25 bg-white/5 px-2 py-1 text-[10px] font-semibold text-zinc-200 hover:bg-white/10 sm:px-2.5 sm:py-1.5 sm:text-xs"
                      >
                        Default
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeletePersona(p.id)}
                      title="Delete persona"
                      className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Security & Session */}
      {activeTab === "security" && (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:mt-6 sm:gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleChangePassword}
            className="cosmic-card space-y-4 rounded-2xl p-4 sm:rounded-3xl sm:p-6 lg:col-span-7"
          >
            <div>
              <h2 className="text-base font-extrabold text-white">Change Password</h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                Update your password anytime. Minimum 6 characters.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-400"
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-violet-400/25 bg-[#0c0e1e] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-400"
                />
              </div>
            </div>

            {passwordError && <p className="text-xs text-rose-300">{passwordError}</p>}
            {passwordNotice && <p className="text-xs text-emerald-300">{passwordNotice}</p>}

            <button
              type="submit"
              disabled={savingPassword}
              className="cosmic-glow-btn inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white disabled:opacity-60"
            >
              <Lock className="h-3.5 w-3.5" />
              {savingPassword ? "Updating..." : "Update Password"}
            </button>
          </form>

          <div className="cosmic-card flex flex-col justify-between gap-4 rounded-2xl p-4 sm:rounded-3xl sm:p-6 lg:col-span-5">
            <div>
              <h2 className="text-base font-extrabold text-white">Session</h2>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                Signed in as <strong className="text-zinc-200">{user.email}</strong>. Sign out on
                this device anytime.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate("/");
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs font-bold text-rose-200 transition hover:bg-rose-500/20"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
