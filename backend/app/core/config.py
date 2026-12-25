import os
from pathlib import Path


def _load_dotenv_if_present():
    """Minimal dependency-free .env loader for local development."""
    env_path = Path(__file__).resolve().parents[2] / ".env"
    if not env_path.is_file():
        return
    try:
        for raw in env_path.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val
    except OSError:
        pass


_load_dotenv_if_present()


class Settings:
    PROJECT_NAME: str = "FitTrack AI Backend"
    API_V1_STR: str = "/api"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development").lower()
    SECRET_KEY: str = os.getenv("SECRET_KEY", "")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./fittrack.db")

    # Optional Vision AI Food Recognition configuration (no fake fallbacks)
    FOOD_VISION_PROVIDER: str = os.getenv("FOOD_VISION_PROVIDER", "").strip().lower()
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "") or os.getenv("GOOGLE_API_KEY", "")
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    FOOD_VISION_MODEL: str = os.getenv("FOOD_VISION_MODEL", "").strip()

    def __init__(self):
        if not self.SECRET_KEY:
            if self.ENVIRONMENT == "production":
                raise RuntimeError("SECRET_KEY must be set in production.")
            # Development-only fallback; replace with a private environment value
            # before deployment. Keeping it stable avoids invalidating local tokens.
            self.SECRET_KEY = "fittrack-local-development-only-change-before-deploy"


settings = Settings()
