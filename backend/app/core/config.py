from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    database_url: str = "postgresql://emailmcp:emailmcp@localhost:5432/emailmcp"
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/auth/callback"
    openai_api_key: str = ""
    tinyfish_api_key: str = ""
    frontend_url: str = "http://localhost:3000"
    secret_key: str = "dev-secret-change-in-production"

    model_config = {"env_file": ".env"}


@lru_cache
def get_settings() -> Settings:
    return Settings()
