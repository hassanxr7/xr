"""Runtime configuration, read from environment variables (see .env.example)."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="RIO_", env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://rio@127.0.0.1:5433/rio"
    secret_key: str = "change-me"
    site_url: str = "http://localhost:3000"
    media_dir: str = "/data/media"
    media_url: str = "/media"
    cookie_secure: bool = False
    session_days: int = 30
    staff_session_hours: int = 12
    environment: str = "development"
    smtp_host: str = ""
    smtp_port: int = 465
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = ""
    partners_inbox: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
