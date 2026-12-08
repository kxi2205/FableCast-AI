from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    app_name: str = "Fablecast AI"
    app_tagline: str = "Create AI characters. Write worlds. Recast any story."
    database_url: str = f"sqlite+aiosqlite:///{(BACKEND_ROOT / 'data' / 'fablecast.db').as_posix()}"
    jwt_secret: str = "fablecast-dev-secret-change-in-production-9f8e7d6c5b4a"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24 * 7  # 7 days

    llm_provider: str = "auto"  # auto | gemini | groq | cerebras | openrouter | mistral | demo
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash"
    gemini_plus_model: str = "gemini-3.5-flash"
    gemini_embedding_model: str = "gemini-embedding-001"
    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-120b"
    groq_plus_model: str = "openai/gpt-oss-120b"
    cerebras_api_key: str = ""
    cerebras_model: str = "llama-3.3-70b"
    openrouter_api_key: str = ""
    openrouter_model: str = "meta-llama/llama-3.3-70b-instruct:free"
    mistral_api_key: str = ""
    mistral_model: str = "mistral-small-latest"
    sambanova_api_key: str = ""
    sambanova_model: str = "Meta-Llama-3.3-70B-Instruct"
    github_models_token: str = ""
    github_models_model: str = "openai/gpt-4o-mini"

    # Monetization & Affiliate Config (plug in once live)
    adsense_client_id: str = ""  # e.g., ca-pub-1234567890123456
    amazon_associate_tag: str = ""  # e.g., fablecast-21
    plus_checkout_url: str = ""  # Lemon Squeezy / Razorpay / Stripe payment link
    boost_checkout_url: str = ""
    allow_demo_billing: bool = True  # Set False in production once payment webhooks are live

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def active_llm_provider(self) -> str:
        provider = self.llm_provider.lower().strip()
        if provider == "auto":
            if self.groq_api_key.strip():
                return "groq"
            if self.cerebras_api_key.strip():
                return "cerebras"
            if self.gemini_api_key.strip():
                return "gemini"
            if self.openrouter_api_key.strip():
                return "openrouter"
            if self.mistral_api_key.strip():
                return "mistral"
            if self.sambanova_api_key.strip():
                return "sambanova"
            if self.github_models_token.strip():
                return "github"
            return "demo"
        if provider == "gemini" and not self.gemini_api_key.strip():
            return "demo"
        if provider == "groq" and not self.groq_api_key.strip():
            return "demo"
        if provider == "cerebras" and not self.cerebras_api_key.strip():
            return "demo"
        if provider == "openrouter" and not self.openrouter_api_key.strip():
            return "demo"
        if provider == "mistral" and not self.mistral_api_key.strip():
            return "demo"
        return provider


@lru_cache
def get_settings() -> Settings:
    return Settings()
