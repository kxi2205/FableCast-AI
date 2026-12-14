from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


NarrativeMode = Literal["split_scene", "user_led_plot", "classic_rp"]


class ChatSessionCreate(BaseModel):
    character_id: str
    narrative_mode: NarrativeMode = "split_scene"
    user_persona_id: Optional[str] = None
    greeting_index: int = Field(default=0, ge=0)
    trope_id: Optional[str] = None


class StoryPlaythroughCreate(BaseModel):
    story_id: str
    cast_assignments: dict[str, Optional[str]] = Field(default_factory=dict)
    user_role_id: Optional[str] = None
    user_persona_id: Optional[str] = None
    narrative_mode: NarrativeMode = "split_scene"


class ChatSessionUpdate(BaseModel):
    narrative_mode: Optional[NarrativeMode] = None
    user_persona_id: Optional[str] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=160)
    current_chapter_index: Optional[int] = Field(default=None, ge=0)


class SendMessageRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=6000)
    message_type: Literal["speech", "narration", "classic_rp"] = "classic_rp"


class MessageUpdateRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=6000)


class SwitchVariantRequest(BaseModel):
    variant_index: int = Field(..., ge=0)


class MessageOut(BaseModel):
    id: str
    session_id: str
    turn_group_id: str
    sequence_index: int
    variant_index: int = 0
    sender_type: str
    message_type: str
    speaker_name: str
    role_id: Optional[str] = None
    character_bot_id: Optional[str] = None
    content: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ChatCharacterSummary(BaseModel):
    id: str
    name: str
    tagline: str
    avatar_url: str
    allow_story_casting: bool

    model_config = {"from_attributes": True}


class ChatStorySummary(BaseModel):
    id: str
    title: str
    genre: str
    synopsis: str
    source_type: str = "original"
    book_affiliate_url: str = ""
    chapter_count: int = 0


class ActiveCastMemberOut(BaseModel):
    role_id: str
    slot_type: str
    role_name: str
    default_character_name: str
    active_name: str
    avatar_url: str
    is_recast: bool
    is_user_role: bool
    character_bot_id: Optional[str] = None


class ChatSessionSummary(BaseModel):
    id: str
    mode: str
    narrative_mode: str
    character_id: Optional[str] = None
    character: Optional[ChatCharacterSummary] = None
    story_id: Optional[str] = None
    story: Optional[ChatStorySummary] = None
    user_persona_id: Optional[str] = None
    user_role_id: Optional[str] = None
    title: str
    greeting_index: int
    current_chapter_index: int = 0
    is_published: bool = False
    published_title: str = ""
    published_summary: str = ""
    created_at: datetime
    updated_at: datetime
    last_message_preview: str = ""

    model_config = {"from_attributes": True}


class StoryChapterGuideOut(BaseModel):
    chapter_number: int
    title: str
    plot_beats: list[str] = Field(default_factory=list)


class CharacterSecretOut(BaseModel):
    level: int
    required_affinity: int
    title: str
    unlocked: bool
    content: str


class SuggestedChoiceOut(BaseModel):
    label: str
    message: str


class ChatSessionDetail(ChatSessionSummary):
    messages: list[MessageOut] = Field(default_factory=list)
    active_cast: list[ActiveCastMemberOut] = Field(default_factory=list)
    story_chapters: list[StoryChapterGuideOut] = Field(default_factory=list)
    active_provider: str = "demo"
    last_turn_group_id: Optional[str] = None
    last_turn_variant_index: int = 0
    last_turn_variant_count: int = 1
    free_retry_limit: int = 20
    affinity_score: int = 15
    affinity_stage: str = "Stranger"
    affinity_next_milestone: int = 25
    suggested_choices: list[SuggestedChoiceOut] = Field(default_factory=list)
    character_secrets: list[CharacterSecretOut] = Field(default_factory=list)
    trope_id: str = ""


class SendMessageResponse(BaseModel):
    user_message: MessageOut
    assistant_messages: list[MessageOut]
    provider_used: str
    memory_consolidated: bool = False
    affinity_score: int = 15
    affinity_delta: int = 0
    affinity_stage: str = "Stranger"
    affinity_next_milestone: int = 25
    suggested_choices: list[SuggestedChoiceOut] = Field(default_factory=list)
    character_secrets: list[CharacterSecretOut] = Field(default_factory=list)
    newly_unlocked_secret: Optional[str] = None


class MemoryChunkOut(BaseModel):
    id: str
    namespace: str
    chunk_type: str
    title: str
    content: str
    embedding_model: str
    created_at: datetime

    model_config = {"from_attributes": True}


class PinMemoryRequest(BaseModel):
    title: str = Field(default="Pinned Canon Note", min_length=1, max_length=120)
    content: str = Field(..., min_length=3, max_length=2000)


class SessionMemoryOverview(BaseModel):
    session_id: str
    rolling_summary: str
    story_chunks_count: int
    character_chunks_count: int
    session_memories: list[MemoryChunkOut] = Field(default_factory=list)
