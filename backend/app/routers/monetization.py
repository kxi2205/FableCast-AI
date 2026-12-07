from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.character import CharacterBot
from app.models.story import Story
from app.models.user import User

router = APIRouter(prefix="/api/monetization", tags=["monetization"])


class BoostRequest(BaseModel):
    target_type: Literal["character", "story"]
    target_id: str
    hours: int = Field(default=24, ge=1, le=168)


class RewardUnlockResponse(BaseModel):
    reward_credits: int
    message: str


class BoostResponse(BaseModel):
    target_type: str
    target_id: str
    featured_until: datetime
    message: str


class PlanToggleResponse(BaseModel):
    plan_tier: str
    reward_credits: int


@router.get("/config")
async def get_monetization_config():
    s = get_settings()
    return {
        "adsense_client_id": s.adsense_client_id.strip(),
        "amazon_associate_tag": s.amazon_associate_tag.strip(),
        "plus_checkout_url": s.plus_checkout_url.strip(),
        "boost_checkout_url": s.boost_checkout_url.strip(),
        "allow_demo_billing": s.allow_demo_billing,
        "free_limits": {
            "max_recast_roles": 2,
            "max_personas": 2,
            "max_pinned_memories": 3,
        },
        "plus_price_display": "$7.99 / mo",
        "plus_price_inr": "₹299 / mo",
        "boost_price_display": "$2 / 24h (₹99)",
    }


@router.post("/reward-unlock", response_model=RewardUnlockResponse)
async def claim_reward_unlock(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Grants +1 Reward Pass after the user voluntarily completes a 15s opt-in rewarded ad clip."""
    current_user.reward_credits = (current_user.reward_credits or 0) + 1
    await db.commit()
    await db.refresh(current_user)
    return RewardUnlockResponse(
        reward_credits=current_user.reward_credits,
        message="Reward Pass unlocked! You can now recast all roles in your next story run.",
    )


@router.post("/boost", response_model=BoostResponse)
async def boost_creation(
    payload: BoostRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Features a creator's Character Bot or Story at the top of Discover for 24h."""
    if payload.target_type == "character":
        obj = (
            await db.execute(
                select(CharacterBot).where(
                    CharacterBot.id == payload.target_id,
                    CharacterBot.creator_id == current_user.id,
                )
            )
        ).scalar_one_or_none()
    else:
        obj = (
            await db.execute(
                select(Story).where(
                    Story.id == payload.target_id,
                    Story.author_id == current_user.id,
                )
            )
        ).scalar_one_or_none()

    if obj is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Creation not found or you are not the creator.",
        )

    # Option B: Included on Fablecast Plus, or spend 1 Reward Pass (earned via 15s opt-in clip)
    if (current_user.plan_tier or "free") != "plus":
        if (current_user.reward_credits or 0) < 1:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail=(
                    "REWARD_OR_PLUS_REQUIRED: Featuring your creation at the top of Discover "
                    "for 24 hours requires Fablecast Plus or 1 Reward Pass."
                ),
            )
        current_user.reward_credits -= 1

    now = datetime.now(timezone.utc)
    base = obj.featured_until
    if base and base.tzinfo is None:
        base = base.replace(tzinfo=timezone.utc)
    start = base if (base and base > now) else now
    obj.featured_until = start + timedelta(hours=payload.hours)
    await db.commit()

    dest_label = "Stories" if payload.target_type == "story" else "Discover"
    return BoostResponse(
        target_type=payload.target_type,
        target_id=payload.target_id,
        featured_until=obj.featured_until,
        message=f"Featured at the top of {dest_label} for {payload.hours} hours!",
    )


@router.post("/toggle-plus-demo", response_model=PlanToggleResponse)
async def toggle_plus_demo(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Sandbox helper (only active when ALLOW_DEMO_BILLING=true) to preview Free vs Plus."""
    settings = get_settings()
    if not settings.allow_demo_billing:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo billing toggle is disabled in production.",
        )
    current_user.plan_tier = "free" if current_user.plan_tier == "plus" else "plus"
    await db.commit()
    await db.refresh(current_user)
    return PlanToggleResponse(
        plan_tier=current_user.plan_tier,
        reward_credits=current_user.reward_credits or 0,
    )
