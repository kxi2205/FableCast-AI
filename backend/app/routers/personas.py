from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User, UserPersona
from app.schemas.persona import PersonaCreate, PersonaOut, PersonaUpdate

router = APIRouter(prefix="/api/personas", tags=["personas"])


@router.get("", response_model=list[PersonaOut])
async def list_personas(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(UserPersona)
        .where(UserPersona.user_id == current_user.id)
        .order_by(UserPersona.is_default.desc(), UserPersona.created_at.desc())
    )
    return [PersonaOut.model_validate(p) for p in result.scalars().all()]


@router.post("", response_model=PersonaOut, status_code=status.HTTP_201_CREATED)
async def create_persona(
    payload: PersonaCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if payload.is_default:
        await db.execute(
            update(UserPersona)
            .where(UserPersona.user_id == current_user.id)
            .values(is_default=False)
        )

    persona = UserPersona(
        user_id=current_user.id,
        name=payload.name.strip(),
        avatar_url=payload.avatar_url.strip(),
        description=payload.description.strip(),
        is_default=payload.is_default,
    )
    db.add(persona)
    await db.commit()
    await db.refresh(persona)
    return PersonaOut.model_validate(persona)


@router.patch("/{persona_id}", response_model=PersonaOut)
async def update_persona(
    persona_id: str,
    payload: PersonaUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(UserPersona).where(
            UserPersona.id == persona_id, UserPersona.user_id == current_user.id
        )
    )
    persona = result.scalar_one_or_none()
    if not persona:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Persona not found.")

    if payload.is_default is True:
        await db.execute(
            update(UserPersona)
            .where(UserPersona.user_id == current_user.id, UserPersona.id != persona_id)
            .values(is_default=False)
        )

    for field, value in payload.model_dump(exclude_unset=True).items():
        if isinstance(value, str):
            value = value.strip()
        setattr(persona, field, value)

    await db.commit()
    await db.refresh(persona)
    return PersonaOut.model_validate(persona)


@router.delete("/{persona_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_persona(
    persona_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(UserPersona).where(
            UserPersona.id == persona_id, UserPersona.user_id == current_user.id
        )
    )
    persona = result.scalar_one_or_none()
    if not persona:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Persona not found.")

    await db.delete(persona)
    await db.commit()
