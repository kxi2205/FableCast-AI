import os
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import BACKEND_ROOT
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.upload import UploadedAsset
from app.models.user import User

router = APIRouter(tags=["uploads"])

ALLOWED_EXTENSIONS: dict[str, str] = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
}
MAX_IMAGE_BYTES = 4 * 1024 * 1024  # 4 MB


@router.post("/api/uploads/image", status_code=status.HTTP_201_CREATED)
async def upload_image(
    file: UploadFile = File(...),
    _current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    ext = os.path.splitext((file.filename or "").lower())[1]
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image format. Please upload PNG, JPG, WEBP, or GIF.",
        )

    data = await file.read()
    if not data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image must be smaller than 4 MB.",
        )

    filename = f"{uuid.uuid4().hex}{ext}"
    content_type = ALLOWED_EXTENSIONS[ext]

    # Store persistently in database so uploads survive cloud container restarts
    asset = UploadedAsset(filename=filename, content_type=content_type, data=data)
    db.add(asset)
    await db.commit()

    # Best-effort local cache write for dev convenience
    try:
        upload_dir = BACKEND_ROOT / "data" / "uploads"
        upload_dir.mkdir(parents=True, exist_ok=True)
        (upload_dir / filename).write_bytes(data)
    except OSError:
        pass

    return {"url": f"/uploads/{filename}"}


@router.get("/uploads/{filename}")
async def serve_uploaded_image(filename: str, db: AsyncSession = Depends(get_db)):
    # Sanitize filename to prevent path traversal
    safe_name = os.path.basename(filename)
    if safe_name != filename:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    res = await db.execute(select(UploadedAsset).where(UploadedAsset.filename == safe_name))
    asset = res.scalar_one_or_none()
    if asset:
        return Response(
            content=asset.data,
            media_type=asset.content_type,
            headers={"Cache-Control": "public, max-age=31536000, immutable"},
        )

    # Fallback to local disk for pre-existing local dev uploads
    local_path = BACKEND_ROOT / "data" / "uploads" / safe_name
    if local_path.is_file():
        ext = os.path.splitext(safe_name.lower())[1]
        return Response(
            content=local_path.read_bytes(),
            media_type=ALLOWED_EXTENSIONS.get(ext, "application/octet-stream"),
            headers={"Cache-Control": "public, max-age=86400"},
        )

    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Image not found")
