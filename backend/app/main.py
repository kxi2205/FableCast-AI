from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from app.core.config import get_settings
from app.core.database import AsyncSessionLocal, init_db
from app.routers import auth, characters, chats, community, monetization, personas, stories, uploads
from app.services.llm_router import get_provider_diagnostics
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

app.add_middleware(GZipMiddleware, minimum_size=500)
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


@app.get("/api/health")
async def health():
    configured_providers = [
        name
        for name, val in (
            ("groq", settings.groq_api_key),
            ("mistral", settings.mistral_api_key),
            ("gemini", settings.gemini_api_key),
            ("sambanova", settings.sambanova_api_key),
            ("github", settings.github_models_token),
            ("cerebras", settings.cerebras_api_key),
            ("openrouter", settings.openrouter_api_key),
        )
        if val.strip()
    ]
    return {
        "status": "ok",
        "app_name": settings.app_name,
        "tagline": settings.app_tagline,
        "active_llm_provider": settings.active_llm_provider,
        "providers_configured": configured_providers,
        "provider_errors": get_provider_diagnostics(),
    }
