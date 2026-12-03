from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class PersonaCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    avatar_url: str = Field(default="", max_length=500)
    description: str = Field(default="", max_length=2000)
    is_default: bool = False


class PersonaUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    avatar_url: Optional[str] = Field(default=None, max_length=500)
    description: Optional[str] = Field(default=None, max_length=2000)
    is_default: Optional[bool] = None


class PersonaOut(BaseModel):
    id: str
    user_id: str
    name: str
    avatar_url: str
    description: str
    is_default: bool
    created_at: datetime

    model_config = {"from_attributes": True}
