import type {
  AuthResponse,
  CastScanResult,
  CharacterCard,
  CharacterDetail,
  CharacterFormPayload,
  ChatMessage,
  ChatSessionDetail,
  ChatSessionSummary,
  ImportBookResponse,
  MemoryChunk,
  MonetizationConfig,
  MyReactions,
  NarrativeMode,
  PublishedPlaythroughCard,
  PublishedPlaythroughDetail,
  PublishReview,
  RoleSlotType,
  SendMessageResponse,
  SessionMemoryOverview,
  StoryCard,
  StoryChapter,
  StoryDetail,
  StoryRole,
  ToggleReactionResponse,
  TropeStarter,
  User,
  UserPersona,
} from "../types";

const TOKEN_KEY = "fablecast_token";
const API_BASE = import.meta.env.VITE_API_BASE || "";

const GET_CACHE_TTL_MS = 30_000;
const CACHEABLE_PREFIXES = [
  "/api/characters/discover",
  "/api/stories/discover",
  "/api/playthroughs",
  "/api/monetization/config",
];
const getCache = new Map<string, { expiresAt: number; data: unknown }>();
const inflightGets = new Map<string, Promise<unknown>>();

export function clearApiCache() {
  getCache.clear();
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  getCache.clear();
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const token = getStoredToken();
  const isCacheable =
    method === "GET" && CACHEABLE_PREFIXES.some((prefix) => path.startsWith(prefix));
  const cacheKey = `${token ? "auth" : "anon"}:${path}`;

  if (method !== "GET") {
    getCache.clear();
  } else if (isCacheable) {
    const cached = getCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
    const pending = inflightGets.get(cacheKey);
    if (pending) {
      return pending as Promise<T>;
    }
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const runFetch = async (): Promise<T> => {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });

    if (res.status === 204) {
      return undefined as T;
    }

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const detail = data?.detail || `Request failed (${res.status})`;
      throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
    }
    if (isCacheable) {
      getCache.set(cacheKey, { expiresAt: Date.now() + GET_CACHE_TTL_MS, data });
    }
    return data as T;
  };

  if (isCacheable) {
    const promise = runFetch().finally(() => {
      inflightGets.delete(cacheKey);
    });
    inflightGets.set(cacheKey, promise);
    return promise;
  }

  return runFetch();
}

export const api = {
  // Health
  health: () =>
    request<{ status: string; app_name: string; tagline: string; active_llm_provider: string }>(
      "/api/health"
    ),

  // Auth & Account
  signup: (body: { username: string; email: string; password: string; display_name?: string }) =>
    request<AuthResponse>("/api/auth/signup", { method: "POST", body: JSON.stringify(body) }),
  login: (body: { identifier: string; password: string }) =>
    request<AuthResponse>("/api/auth/login", { method: "POST", body: JSON.stringify(body) }),
  me: () => request<User>("/api/auth/me"),
  updateProfile: (
    body: Partial<{
      display_name: string;
      avatar_url: string;
      bio: string;
      show_nsfw: boolean;
      default_narrative_mode: NarrativeMode;
    }>
  ) => request<User>("/api/auth/me", { method: "PATCH", body: JSON.stringify(body) }),
  changePassword: (body: { current_password: string; new_password: string }) =>
    request<{ message: string }>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // Personas
  listPersonas: () => request<UserPersona[]>("/api/personas"),
  createPersona: (body: { name: string; avatar_url?: string; description?: string; is_default?: boolean }) =>
    request<UserPersona>("/api/personas", { method: "POST", body: JSON.stringify(body) }),
  updatePersona: (id: string, body: Partial<{ name: string; avatar_url: string; description: string; is_default: boolean }>) =>
    request<UserPersona>(`/api/personas/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deletePersona: (id: string) => request<void>(`/api/personas/${id}`, { method: "DELETE" }),

  // Characters
  discoverCharacters: (params?: {
    q?: string;
    tag?: string;
    tags?: string[];
    castable_only?: boolean;
    sort?: "popular" | "newest";
    limit?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set("q", params.q);
    if (params?.tags && params.tags.length > 0) sp.set("tags", params.tags.join(","));
    else if (params?.tag) sp.set("tag", params.tag);
    if (params?.castable_only) sp.set("castable_only", "true");
    if (params?.sort) sp.set("sort", params.sort);
    if (params?.limit) sp.set("limit", String(params.limit));
    const qs = sp.toString();
    return request<CharacterCard[]>(`/api/characters/discover${qs ? `?${qs}` : ""}`);
  },
  myCharacters: () => request<CharacterCard[]>("/api/characters/mine"),
  getCharacter: (id: string) => request<CharacterDetail>(`/api/characters/${id}`),
  createCharacter: (body: CharacterFormPayload) =>
    request<CharacterDetail>("/api/characters", { method: "POST", body: JSON.stringify(body) }),
  updateCharacter: (id: string, body: Partial<CharacterFormPayload>) =>
    request<CharacterDetail>(`/api/characters/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteCharacter: (id: string) => request<void>(`/api/characters/${id}`, { method: "DELETE" }),
  importCCv2: (card_json: Record<string, unknown>, visibility: "public" | "unlisted" | "private" = "private") =>
    request<CharacterDetail>("/api/characters/import-ccv2", {
      method: "POST",
      body: JSON.stringify({ card_json, visibility, allow_story_casting: true }),
    }),
  exportCCv2: (id: string) => request<Record<string, unknown>>(`/api/characters/${id}/export-ccv2`),

  // Chats & Story Playthroughs
  listTropeStarters: () => request<TropeStarter[]>("/api/chats/tropes"),
  listChats: (params?: { character_id?: string; story_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.character_id) qs.set("character_id", params.character_id);
    if (params?.story_id) qs.set("story_id", params.story_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<ChatSessionSummary[]>(`/api/chats${suffix}`);
  },
  createChat: (body: {
    character_id: string;
    narrative_mode?: NarrativeMode;
    user_persona_id?: string | null;
    greeting_index?: number;
    trope_id?: string | null;
  }) => request<ChatSessionDetail>("/api/chats", { method: "POST", body: JSON.stringify(body) }),
  createStoryPlaythrough: (body: {
    story_id: string;
    cast_assignments: Record<string, string | null>;
    user_role_id?: string | null;
    user_persona_id?: string | null;
    narrative_mode?: NarrativeMode;
  }) =>
    request<ChatSessionDetail>("/api/chats/story", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  getChat: (id: string) => request<ChatSessionDetail>(`/api/chats/${id}`),
  updateChat: (
    id: string,
    body: {
      narrative_mode?: NarrativeMode;
      user_persona_id?: string | null;
      title?: string;
      current_chapter_index?: number;
    }
  ) => request<ChatSessionDetail>(`/api/chats/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  sendMessage: (
    sessionId: string,
    body: { content: string; message_type?: "speech" | "narration" | "classic_rp" }
  ) =>
    request<SendMessageResponse>(`/api/chats/${sessionId}/messages`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  regenerateTurn: (sessionId: string) =>
    request<ChatMessage[]>(`/api/chats/${sessionId}/regenerate`, { method: "POST" }),
  switchTurnVariant: (sessionId: string, turnGroupId: string, variantIndex: number) =>
    request<ChatSessionDetail>(`/api/chats/${sessionId}/turns/${turnGroupId}/variant`, {
      method: "PATCH",
      body: JSON.stringify({ variant_index: variantIndex }),
    }),
  editMessage: (sessionId: string, messageId: string, content: string) =>
    request<ChatSessionDetail>(`/api/chats/${sessionId}/messages/${messageId}`, {
      method: "PATCH",
      body: JSON.stringify({ content }),
    }),
  deleteMessage: (sessionId: string, messageId: string) =>
    request<ChatSessionDetail>(`/api/chats/${sessionId}/messages/${messageId}`, {
      method: "DELETE",
    }),
  rewindToMessage: (sessionId: string, messageId: string) =>
    request<ChatSessionDetail>(`/api/chats/${sessionId}/messages/${messageId}/rewind`, {
      method: "POST",
    }),
  branchChatFromMessage: (sessionId: string, messageId: string) =>
    request<ChatSessionDetail>(`/api/chats/${sessionId}/messages/${messageId}/branch`, {
      method: "POST",
    }),
  deleteChat: (sessionId: string) => request<void>(`/api/chats/${sessionId}`, { method: "DELETE" }),

  // RAG Memory Drawer
  getSessionMemory: (sessionId: string) =>
    request<SessionMemoryOverview>(`/api/chats/${sessionId}/memory`),
  pinSessionMemory: (sessionId: string, body: { title: string; content: string }) =>
    request<MemoryChunk>(`/api/chats/${sessionId}/memory`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  consolidateSessionMemory: (sessionId: string) =>
    request<MemoryChunk>(`/api/chats/${sessionId}/memory/consolidate`, { method: "POST" }),
  deleteSessionMemory: (sessionId: string, chunkId: string) =>
    request<void>(`/api/chats/${sessionId}/memory/${chunkId}`, { method: "DELETE" }),

  // Stories, Chapters & Hybrid Cast Studio
  discoverStories: (params?: { q?: string; genre?: string; sort?: "popular" | "newest" }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set("q", params.q);
    if (params?.genre && params.genre !== "all") sp.set("genre", params.genre);
    if (params?.sort) sp.set("sort", params.sort);
    const qs = sp.toString();
    return request<StoryCard[]>(`/api/stories/discover${qs ? `?${qs}` : ""}`);
  },
  myStories: () => request<StoryCard[]>("/api/stories/mine"),
  getStory: (id: string) => request<StoryDetail>(`/api/stories/${id}`),
  createStory: (body: {
    title: string;
    synopsis?: string;
    genre?: string;
    cover_url?: string;
    world_lore?: string;
    tags?: string[];
  }) => request<StoryDetail>("/api/stories", { method: "POST", body: JSON.stringify(body) }),
  updateStory: (
    id: string,
    body: Partial<{
      title: string;
      synopsis: string;
      genre: string;
      cover_url: string;
      book_affiliate_url: string;
      world_lore: string;
      tags: string[];
    }>
  ) => request<StoryDetail>(`/api/stories/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteStory: (id: string) => request<void>(`/api/stories/${id}`, { method: "DELETE" }),

  addChapter: (storyId: string, body: { title: string; content_html?: string }) =>
    request<StoryChapter>(`/api/stories/${storyId}/chapters`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateChapter: (
    storyId: string,
    chapterId: string,
    body: Partial<{ title: string; content_html: string; chapter_number: number }>
  ) =>
    request<StoryChapter>(`/api/stories/${storyId}/chapters/${chapterId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  deleteChapter: (storyId: string, chapterId: string) =>
    request<void>(`/api/stories/${storyId}/chapters/${chapterId}`, { method: "DELETE" }),
  scanChapterCast: (storyId: string, chapterId: string) =>
    request<CastScanResult>(`/api/stories/${storyId}/chapters/${chapterId}/scan-cast`, {
      method: "POST",
    }),

  addRole: (
    storyId: string,
    body: {
      slot_type: RoleSlotType;
      role_name: string;
      character_name: string;
      aliases?: string[];
      role_description?: string;
      plot_function?: string;
      default_personality?: string;
      default_backstory?: string;
      is_recastable?: boolean;
    }
  ) =>
    request<StoryRole>(`/api/stories/${storyId}/roles`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateRole: (
    storyId: string,
    roleId: string,
    body: Partial<{
      slot_type: RoleSlotType;
      role_name: string;
      character_name: string;
      role_description: string;
      plot_function: string;
      default_personality: string;
      default_backstory: string;
      is_recastable: boolean;
      is_confirmed: boolean;
    }>
  ) =>
    request<StoryRole>(`/api/stories/${storyId}/roles/${roleId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  deleteRole: (storyId: string, roleId: string) =>
    request<void>(`/api/stories/${storyId}/roles/${roleId}`, { method: "DELETE" }),

  preparePublishStory: (storyId: string) =>
    request<PublishReview>(`/api/stories/${storyId}/prepare-publish`, { method: "POST" }),
  publishStory: (
    storyId: string,
    roles?: Array<{
      id: string;
      slot_type: RoleSlotType;
      role_name: string;
      character_name: string;
      role_description: string;
      default_personality: string;
      is_recastable: boolean;
      keep: boolean;
    }>
  ) =>
    request<StoryDetail>(`/api/stories/${storyId}/publish`, {
      method: "POST",
      body: JSON.stringify({ roles }),
    }),

  importBook: async (params: {
    file?: File | null;
    pastedText?: string;
    title?: string;
    genre?: string;
    synopsis?: string;
    autoExtractCast?: boolean;
    isPublishedBook?: boolean;
    bookAffiliateUrl?: string;
  }): Promise<ImportBookResponse> => {
    const token = getStoredToken();
    const form = new FormData();
    if (params.file) form.append("file", params.file);
    if (params.pastedText) form.append("pasted_text", params.pastedText);
    if (params.title) form.append("title", params.title);
    form.append("genre", params.genre || "fantasy");
    if (params.synopsis) form.append("synopsis", params.synopsis);
    form.append("auto_extract_cast", String(params.autoExtractCast ?? true));
    form.append("is_published_book", String(params.isPublishedBook ?? false));
    if (params.bookAffiliateUrl) form.append("book_affiliate_url", params.bookAffiliateUrl);

    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${API_BASE}/api/stories/import`, {
      method: "POST",
      headers,
      body: form,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(data?.detail || `Import failed (${res.status})`);
    }
    return data as ImportBookResponse;
  },

  // Phase 4: Publish Playthroughs, Public Reader & Community Likes/Bookmarks
  publishPlaythrough: (sessionId: string, body: { published_title: string; published_summary?: string }) =>
    request<PublishedPlaythroughCard>(`/api/chats/${sessionId}/publish`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  unpublishPlaythrough: (sessionId: string) =>
    request<void>(`/api/chats/${sessionId}/unpublish`, { method: "POST" }),
  listPlaythroughs: (params?: { q?: string; mode?: "all" | "story_playthrough" | "character_chat"; sort?: "popular" | "newest" }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set("q", params.q);
    if (params?.mode && params.mode !== "all") sp.set("mode", params.mode);
    if (params?.sort) sp.set("sort", params.sort);
    const qs = sp.toString();
    return request<PublishedPlaythroughCard[]>(`/api/playthroughs${qs ? `?${qs}` : ""}`);
  },
  getPlaythrough: (sessionId: string) =>
    request<PublishedPlaythroughDetail>(`/api/playthroughs/${sessionId}`),
  getMyReactions: () => request<MyReactions>("/api/community/mine"),
  toggleReaction: (body: {
    target_type: "character" | "story" | "playthrough";
    target_id: string;
    reaction_type: "like" | "bookmark";
  }) =>
    request<ToggleReactionResponse>("/api/community/toggle", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // Image Upload (Personas & Character Avatars)
  uploadImage: async (file: File): Promise<{ url: string }> => {
    const token = getStoredToken();
    const form = new FormData();
    form.append("file", file);
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}/api/uploads/image`, {
      method: "POST",
      headers,
      body: form,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(data?.detail || `Image upload failed (${res.status})`);
    }
    const rawUrl = (data as { url: string }).url;
    const resolvedUrl = rawUrl.startsWith("/") && API_BASE ? `${API_BASE}${rawUrl}` : rawUrl;
    return { url: resolvedUrl };
  },

  // Monetization: Config, Reward Passes, Creator Boosts & Plus Tier
  getMonetizationConfig: () => request<MonetizationConfig>("/api/monetization/config"),
  claimRewardUnlock: () =>
    request<{ reward_credits: number; message: string }>("/api/monetization/reward-unlock", {
      method: "POST",
    }),
  boostCreation: (body: { target_type: "character" | "story"; target_id: string; hours?: number }) =>
    request<{ target_type: string; target_id: string; featured_until: string; message: string }>(
      "/api/monetization/boost",
      { method: "POST", body: JSON.stringify(body) }
    ),
  togglePlusDemo: () =>
    request<{ plan_tier: string; reward_credits: number }>("/api/monetization/toggle-plus-demo", {
      method: "POST",
    }),
};
