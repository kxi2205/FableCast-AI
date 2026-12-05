from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import BACKEND_ROOT, get_settings
from app.core.database import AsyncSessionLocal, init_db
from app.routers import auth, characters, chats, community, monetization, personas, stories, uploads
from app.services.seed import seed_starter_data

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await init_db()
    async with AsyncSessionLocal() as db:
        await seed_starter_data(db)
    yield


app = FastAPI(
    title=settings.app_name,
    description=settings.app_tagline,
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(personas.router)
app.include_router(characters.router)
app.include_router(stories.router)
app.include_router(chats.router)
app.include_router(community.router)
app.include_router(monetization.router)
app.include_router(uploads.router)

(BACKEND_ROOT / "data" / "uploads").mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(BACKEND_ROOT / "data" / "uploads")), name="uploads")


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "app_name": settings.app_name,
        "tagline": settings.app_tagline,
        "active_llm_provider": settings.active_llm_provider,
    }
