export type Visibility = "public" | "unlisted" | "private";
export type ContentRating = "everyone" | "teen" | "mature";
export type NarrativeMode = "split_scene" | "user_led_plot" | "classic_rp";
export type RoleSlotType = "male_lead" | "female_lead" | "supporting" | "antagonist" | "custom";

export interface User {
  id: string;
  username: string;
  email: string;
  display_name: string;
  avatar_url: string;
  bio: string;
  plan_tier: "free" | "plus" | string;
  reward_credits: number;
  show_nsfw: boolean;
  default_narrative_mode: NarrativeMode;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface UserPersona {
  id: string;
  user_id: string;
  name: string;
  avatar_url: string;
  description: string;
  is_default: boolean;
  created_at: string;
}

export interface LorebookEntry {
  keywords: string[];
  title: string;
  content: string;
}

export interface CreatorSummary {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string;
}

export interface CharacterCard {
  id: string;
  creator_id: string;
  creator?: CreatorSummary | null;
  name: string;
  tagline: string;
  avatar_url: string;
  short_description: string;
  greeting: string;
  alternate_greetings: string[];
  tags: string[];
  content_rating: ContentRating;
  visibility: Visibility;
  definition_public: boolean;
  allow_story_casting: boolean;
  chat_count: number;
  cast_count: number;
  like_count: number;
  is_featured?: boolean;
  featured_until?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CharacterDetail extends CharacterCard {
  personality_traits: string;
  backstory: string;
  appearance: string;
  scenario: string;
  speaking_style: string;
  example_dialogues: string;
  character_definition: string;
  system_rules: string;
  lorebook_entries: LorebookEntry[];
  can_edit: boolean;
}

export interface CharacterFormPayload {
  name: string;
  tagline: string;
  avatar_url: string;
  short_description: string;
  greeting: string;
  alternate_greetings: string[];
  personality_traits: string;
  backstory: string;
  appearance: string;
  scenario: string;
  speaking_style: string;
  example_dialogues: string;
  character_definition: string;
  system_rules: string;
  lorebook_entries: LorebookEntry[];
  tags: string[];
  content_rating: ContentRating;
  visibility: Visibility;
  definition_public: boolean;
  allow_story_casting: boolean;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  turn_group_id: string;
  sequence_index: number;
  variant_index?: number;
  sender_type: "user" | "character" | "narrator" | "system";
  message_type: "speech" | "narration" | "classic_rp" | "system";
  speaker_name: string;
  role_id?: string | null;
  character_bot_id?: string | null;
  content: string;
  created_at: string;
}

export interface ChatCharacterSummary {
  id: string;
  name: string;
  tagline: string;
  avatar_url: string;
  allow_story_casting: boolean;
}

export interface ChatStorySummary {
  id: string;
  title: string;
  genre: string;
  synopsis: string;
  source_type?: string;
  book_affiliate_url?: string;
  chapter_count: number;
}

export interface ActiveCastMember {
  role_id: string;
  slot_type: RoleSlotType | string;
  role_name: string;
  default_character_name: string;
  active_name: string;
  avatar_url: string;
  is_recast: boolean;
  is_user_role: boolean;
  character_bot_id?: string | null;
}

export interface ChatSessionSummary {
  id: string;
  mode: "character_chat" | "story_playthrough" | string;
  narrative_mode: NarrativeMode;
  character_id?: string | null;
  character?: ChatCharacterSummary | null;
  story_id?: string | null;
  story?: ChatStorySummary | null;
  user_persona_id?: string | null;
  user_role_id?: string | null;
  title: string;
  greeting_index: number;
  current_chapter_index: number;
  is_published: boolean;
  published_title: string;
  published_summary: string;
  created_at: string;
  updated_at: string;
  last_message_preview: string;
}

export interface StoryChapterGuide {
  chapter_number: number;
  title: string;
  plot_beats: string[];
}

export interface CharacterSecret {
  level: number;
  required_affinity: number;
  title: string;
  unlocked: boolean;
  content: string;
}

export interface TropeStarter {
  id: string;
  title: string;
  short_title: string;
  badge: string;
  tagline: string;
}

export interface SuggestedChoice {
  label: string;
  message: string;
}

export interface ChatSessionDetail extends ChatSessionSummary {
  messages: ChatMessage[];
  active_cast: ActiveCastMember[];
  story_chapters?: StoryChapterGuide[];
  active_provider: string;
  last_turn_group_id?: string | null;
  last_turn_variant_index?: number;
  last_turn_variant_count?: number;
  free_retry_limit?: number;
  affinity_score?: number;
  affinity_stage?: string;
  affinity_next_milestone?: number;
  suggested_choices?: SuggestedChoice[];
  character_secrets?: CharacterSecret[];
  trope_id?: string;
}

export interface SendMessageResponse {
  user_message: ChatMessage;
  assistant_messages: ChatMessage[];
  provider_used: string;
  affinity_score?: number;
  affinity_delta?: number;
  affinity_stage?: string;
  affinity_next_milestone?: number;
  suggested_choices?: SuggestedChoice[];
  character_secrets?: CharacterSecret[];
  newly_unlocked_secret?: string | null;
}

export interface StoryChapter {
  id: string;
  story_id: string;
  chapter_number: number;
  title: string;
  content_html: string;
  content_text: string;
  extracted_plot_beats: string[];
  last_scanned_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface StoryRole {
  id: string;
  story_id: string;
  slot_type: RoleSlotType;
  role_name: string;
  character_name: string;
  aliases: string[];
  role_description: string;
  plot_function: string;
  default_personality: string;
  default_backstory: string;
  is_recastable: boolean;
  source: "author" | "ai_detected" | string;
  is_confirmed: boolean;
  sort_order: number;
}

export interface StoryCard {
  id: string;
  author_id: string;
  author?: CreatorSummary | null;
  title: string;
  synopsis: string;
  genre: string;
  cover_url: string;
  tags: string[];
  source_type: string;
  status: "draft" | "published" | string;
  play_count: number;
  like_count: number;
  is_featured?: boolean;
  featured_until?: string | null;
  book_affiliate_url?: string;
  chapter_count: number;
  roles: StoryRole[];
  created_at: string;
  updated_at: string;
  published_at?: string | null;
}

export interface StoryDetail extends StoryCard {
  world_lore: string;
  chapters: StoryChapter[];
  can_edit: boolean;
}

export interface CastScanResult {
  chapter_id: string;
  provider_used: string;
  newly_added_count: number;
  updated_count: number;
  plot_beats: string[];
  roles: StoryRole[];
}

export interface PublishReview {
  story_id: string;
  chapters_scanned: number;
  unconfirmed_count: number;
  roles: StoryRole[];
}

export interface ImportBookResponse {
  story: StoryDetail;
  chapters_imported: number;
  roles_detected: number;
  chunks_indexed: number;
  word_count: number;
}

export interface MemoryChunk {
  id: string;
  namespace: string;
  chunk_type: string;
  title: string;
  content: string;
  embedding_model: string;
  created_at: string;
}

export interface SessionMemoryOverview {
  session_id: string;
  rolling_summary: string;
  story_chunks_count: number;
  character_chunks_count: number;
  session_memories: MemoryChunk[];
}

export interface CastCredit extends ActiveCastMember {
  bot_creator_username?: string | null;
}

export interface PublishedPlaythroughCard {
  id: string;
  mode: string;
  narrative_mode: NarrativeMode;
  published_title: string;
  published_summary: string;
  published_at?: string | null;
  author?: CreatorSummary | null;
  story?: ChatStorySummary | null;
  character?: ChatCharacterSummary | null;
  cast_credits: CastCredit[];
  message_count: number;
  view_count: number;
  like_count: number;
}

export interface PublishedPlaythroughDetail extends PublishedPlaythroughCard {
  messages: ChatMessage[];
}

export interface MyReactions {
  liked_characters: string[];
  bookmarked_characters: string[];
  liked_stories: string[];
  bookmarked_stories: string[];
  liked_playthroughs: string[];
  bookmarked_playthroughs: string[];
}

export interface ToggleReactionResponse {
  target_type: "character" | "story" | "playthrough";
  target_id: string;
  reaction_type: "like" | "bookmark";
  active: boolean;
  like_count?: number | null;
}

export interface MonetizationConfig {
  adsense_client_id: string;
  amazon_associate_tag: string;
  plus_checkout_url: string;
  boost_checkout_url: string;
  allow_demo_billing: boolean;
  free_limits: {
    max_recast_roles: number;
    max_personas: number;
    max_pinned_memories: number;
  };
  plus_price_display: string;
  plus_price_inr: string;
  boost_price_display: string;
}
