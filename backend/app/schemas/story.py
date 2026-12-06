from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.character import CreatorSummary

RoleSlotType = Literal["male_lead", "female_lead", "supporting", "antagonist", "custom"]


class StoryCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=160)
    synopsis: str = Field(default="", max_length=3000)
    genre: str = Field(default="fantasy", max_length=60)
    cover_url: str = Field(default="", max_length=500)
    world_lore: str = Field(default="", max_length=12000)
    tags: list[str] = Field(default_factory=list)


class StoryUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=160)
    synopsis: Optional[str] = Field(default=None, max_length=3000)
    genre: Optional[str] = Field(default=None, max_length=60)
    cover_url: Optional[str] = Field(default=None, max_length=500)
    book_affiliate_url: Optional[str] = Field(default=None, max_length=500)
    world_lore: Optional[str] = Field(default=None, max_length=12000)
    tags: Optional[list[str]] = None


class ChapterCreate(BaseModel):
    title: str = Field(default="Untitled Chapter", min_length=1, max_length=160)
    content_html: str = Field(default="")


class ChapterUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=160)
    content_html: Optional[str] = None
    chapter_number: Optional[int] = Field(default=None, ge=1)


class ChapterOut(BaseModel):
    id: str
    story_id: str
    chapter_number: int
    title: str
    content_html: str
    content_text: str
    extracted_plot_beats: list[str]
    last_scanned_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class StoryRoleCreate(BaseModel):
    slot_type: RoleSlotType = "supporting"
    role_name: str = Field(default="Supporting Character", min_length=1, max_length=80)
    character_name: str = Field(..., min_length=1, max_length=80)
    aliases: list[str] = Field(default_factory=list)
    role_description: str = Field(default="", max_length=1000)
    plot_function: str = Field(default="", max_length=1000)
    default_personality: str = Field(default="", max_length=2000)
    default_backstory: str = Field(default="", max_length=4000)
    is_recastable: bool = True
    is_confirmed: bool = True


class StoryRoleUpdate(BaseModel):
    slot_type: Optional[RoleSlotType] = None
    role_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    character_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    aliases: Optional[list[str]] = None
    role_description: Optional[str] = Field(default=None, max_length=1000)
    plot_function: Optional[str] = Field(default=None, max_length=1000)
    default_personality: Optional[str] = Field(default=None, max_length=2000)
    default_backstory: Optional[str] = Field(default=None, max_length=4000)
    is_recastable: Optional[bool] = None
    is_confirmed: Optional[bool] = None


class StoryRoleOut(BaseModel):
    id: str
    story_id: str
    slot_type: str
    role_name: str
    character_name: str
    aliases: list[str]
    role_description: str
    plot_function: str
    default_personality: str
    default_backstory: str
    is_recastable: bool
    source: str
    is_confirmed: bool
    sort_order: int

    model_config = {"from_attributes": True}


class StoryCardOut(BaseModel):
    id: str
    author_id: str
    author: Optional[CreatorSummary] = None
    title: str
    synopsis: str
    genre: str
    cover_url: str
    tags: list[str]
    source_type: str
    status: str
    play_count: int
    like_count: int = 0
    is_featured: bool = False
    featured_until: Optional[datetime] = None
    book_affiliate_url: str = ""
    chapter_count: int = 0
    roles: list[StoryRoleOut] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
    published_at: Optional[datetime] = None


class StoryDetailOut(StoryCardOut):
    world_lore: str = ""
    chapters: list[ChapterOut] = Field(default_factory=list)
    can_edit: bool = False


class CastScanResult(BaseModel):
    chapter_id: str
    provider_used: str
    newly_added_count: int
    updated_count: int
    plot_beats: list[str]
    roles: list[StoryRoleOut]


class PublishReviewOut(BaseModel):
    story_id: str
    chapters_scanned: int
    unconfirmed_count: int
    roles: list[StoryRoleOut]


class PublishConfirmRole(BaseModel):
    id: str
    slot_type: RoleSlotType
    role_name: str
    character_name: str
    role_description: str = ""
    default_personality: str = ""
    is_recastable: bool = True
    keep: bool = True


class PublishStoryRequest(BaseModel):
    roles: Optional[list[PublishConfirmRole]] = None


class ImportBookResponse(BaseModel):
    story: StoryDetailOut
    chapters_imported: int
    roles_detected: int
    chunks_indexed: int
    word_count: int
