from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    supabase_url: str = "http://127.0.0.1:56321"
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    database_url: str = "postgresql://postgres:postgres@127.0.0.1:56322/postgres"
    worker_database_role: str = "lostlink_worker"
    # Worker uses a report-only storage endpoint via a restricted API credential.
    worker_storage_token: str = ""
    api_url: str = "http://127.0.0.1:8008"
    allowed_origins: str = "http://localhost:8081,http://127.0.0.1:8081"
    model_id: str = "google/siglip2-base-patch16-224"
    model_revision: str = "75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2"
    model_enabled: bool = True
    cpu_threads: int = 2
    worker_enabled: bool = False
    journey_geocoder_url: str = "https://photon.komoot.io/api/"
    journey_router_url: str = "https://valhalla1.openstreetmap.de/route"
    journey_llm_url: str = ""
    journey_llm_model: str = ""
    journey_llm_api_key: str = ""


@lru_cache
def settings() -> Settings:
    return Settings()
