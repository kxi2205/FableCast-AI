from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.character import CreatorSummary
from app.schemas.chat import ActiveCastMemberOut, ChatCharacterSummary, ChatStorySummary, MessageOut


class PublishPlaythroughRequest(BaseModel):
    published_title: str = Field(..., min_length=2, max_length=160)
    published_summary: str = Field(default="", max_length=1000)


class CastCreditOut(ActiveCastMemberOut):
    bot_creator_username: Optional[str] = None


class PublishedPlaythroughCard(BaseModel):
    id: str
    mode: str
    narrative_mode: str
    published_title: str
    published_summary: str
    published_at: Optional[datetime] = None
    author: Optional[CreatorSummary] = None
    story: Optional[ChatStorySummary] = None
    character: Optional[ChatCharacterSummary] = None
    cast_credits: list[CastCreditOut] = Field(default_factory=list)
    message_count: int = 0
    view_count: int = 0
    like_count: int = 0


class PublishedPlaythroughDetail(PublishedPlaythroughCard):
    messages: list[MessageOut] = Field(default_factory=list)


class ToggleReactionRequest(BaseModel):
    target_type: Literal["character", "story", "playthrough"]
    target_id: str
    reaction_type: Literal["like", "bookmark"]


class ToggleReactionResponse(BaseModel):
    target_type: str
    target_id: str
    reaction_type: str
    active: bool
    like_count: Optional[int] = None


class MyReactionsOut(BaseModel):
    liked_characters: list[str] = Field(default_factory=list)
    bookmarked_characters: list[str] = Field(default_factory=list)
    liked_stories: list[str] = Field(default_factory=list)
    bookmarked_stories: list[str] = Field(default_factory=list)
    liked_playthroughs: list[str] = Field(default_factory=list)
    bookmarked_playthroughs: list[str] = Field(default_factory=list)
