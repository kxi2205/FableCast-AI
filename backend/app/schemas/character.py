from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class LorebookEntry(BaseModel):
    keywords: list[str] = Field(default_factory=list)
    title: str = Field(default="", max_length=120)
    content: str = Field(default="", max_length=4000)


class CharacterCreate(BaseModel):
    # Tab 1: Basic Profile
    name: str = Field(..., min_length=1, max_length=80)
    tagline: str = Field(default="", max_length=120)
    avatar_url: str = Field(default="", max_length=500)
    short_description: str = Field(default="", max_length=1000)
    greeting: str = Field(..., min_length=1, max_length=4096)
    alternate_greetings: list[str] = Field(default_factory=list)

    # Tab 2: Deep Personality & Behavior (Character.ai / CCv2)
    personality_traits: str = Field(default="", max_length=4000)
    backstory: str = Field(default="", max_length=12000)
    appearance: str = Field(default="", max_length=2000)
    scenario: str = Field(default="", max_length=4000)
    speaking_style: str = Field(default="", max_length=2000)
    example_dialogues: str = Field(default="", max_length=12000)
    character_definition: str = Field(default="", max_length=32000)
    system_rules: str = Field(default="", max_length=4000)
    lorebook_entries: list[LorebookEntry] = Field(default_factory=list)

    # Discovery & Casting Permissions
    tags: list[str] = Field(default_factory=list)
    content_rating: Literal["everyone", "teen", "mature"] = "everyone"
    visibility: Literal["public", "unlisted", "private"] = "public"
    definition_public: bool = False
    allow_story_casting: bool = True


class CharacterUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    tagline: Optional[str] = Field(default=None, max_length=120)
    avatar_url: Optional[str] = Field(default=None, max_length=500)
    short_description: Optional[str] = Field(default=None, max_length=1000)
    greeting: Optional[str] = Field(default=None, min_length=1, max_length=4096)
    alternate_greetings: Optional[list[str]] = None

    personality_traits: Optional[str] = Field(default=None, max_length=4000)
    backstory: Optional[str] = Field(default=None, max_length=12000)
    appearance: Optional[str] = Field(default=None, max_length=2000)
    scenario: Optional[str] = Field(default=None, max_length=4000)
    speaking_style: Optional[str] = Field(default=None, max_length=2000)
    example_dialogues: Optional[str] = Field(default=None, max_length=12000)
    character_definition: Optional[str] = Field(default=None, max_length=32000)
    system_rules: Optional[str] = Field(default=None, max_length=4000)
    lorebook_entries: Optional[list[LorebookEntry]] = None

    tags: Optional[list[str]] = None
    content_rating: Optional[Literal["everyone", "teen", "mature"]] = None
    visibility: Optional[Literal["public", "unlisted", "private"]] = None
    definition_public: Optional[bool] = None
    allow_story_casting: Optional[bool] = None


class CreatorSummary(BaseModel):
    id: str
    username: str
    display_name: str
    avatar_url: str

    model_config = {"from_attributes": True}


class CharacterCardOut(BaseModel):
    id: str
    creator_id: str
    creator: Optional[CreatorSummary] = None
    name: str
    tagline: str
    avatar_url: str
    short_description: str
    greeting: str
    alternate_greetings: list[str]
    tags: list[str]
    content_rating: str
    visibility: str
    definition_public: bool
    allow_story_casting: bool
    chat_count: int
    cast_count: int
    like_count: int = 0
    is_featured: bool = False
    featured_until: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class CharacterDetailOut(CharacterCardOut):
    personality_traits: str = ""
    backstory: str = ""
    appearance: str = ""
    scenario: str = ""
    speaking_style: str = ""
    example_dialogues: str = ""
    character_definition: str = ""
    system_rules: str = ""
    lorebook_entries: list[LorebookEntry] = Field(default_factory=list)
    can_edit: bool = False


class CCv2ImportRequest(BaseModel):
    card_json: dict
    visibility: Literal["public", "unlisted", "private"] = "private"
    allow_story_casting: bool = True
