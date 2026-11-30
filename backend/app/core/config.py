"""Конфигурация приложения (переменные окружения) через pydantic-settings."""

from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # --- Приложение ---
    API_V1_STR: str = "/api"
    SECRET_KEY: str = "dev-secret-change-me-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # --- База данных ---
    # По умолчанию SQLite для локальной разработки; в docker-compose переопределяется на PostgreSQL
    DATABASE_URL: str = "sqlite:///./usi.db"
    REDIS_URL: str = "redis://localhost:6379/0"

    # --- MQTT брокер ---
    MQTT_HOST: str = "localhost"
    MQTT_PORT: int = 1883
    MQTT_USER: str = ""
    MQTT_PASSWORD: str = ""

    # --- Директория с бинарниками прошивок (OTA) ---
    FIRMWARE_DIR: str = "./static/firmware"

    # --- Публичный URL бэкенда (формируем прямые ссылки на прошивку для устройств) ---
    BACKEND_URL: str = "http://localhost:8000"

    # --- CORS ---
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


@lru_cache()
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
