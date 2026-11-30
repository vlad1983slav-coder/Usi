"""Точка входа FastAPI: routers, CORS, жизненный цикл (MQTT-сервис)."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import auth, devices, widgets, firmware, ota, usb
from app.core.config import settings
from app.core.database import Base, engine
from app.services.mqtt_service import mqtt_service


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Создать таблицы, если alembic не применялся (локальная разработка на SQLite)
    Base.metadata.create_all(bind=engine)
    # Запустить MQTT-клиент в фоновом потоке
    mqtt_service.start()
    yield
    mqtt_service.stop()


app = FastAPI(
    title="USI IoT Platform",
    description="Self-hosted платформа управления устройствами (аналог RemoteXY / Blynk)",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS — фронтенд на другом порту/домене
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# REST API (все эндпоинты под префиксом /api)
app.include_router(auth.router, prefix="/api")
app.include_router(devices.router, prefix="/api")
app.include_router(widgets.router, prefix="/api")
app.include_router(firmware.router, prefix="/api")
app.include_router(ota.router, prefix="/api")
app.include_router(usb.router, prefix="/api")


@app.get("/api/health")
def health():
    return {"status": "ok"}
