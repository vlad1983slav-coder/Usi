"""USB-прошивка через локальный Python-агент (esptool.py).

Браузер не имеет прямого доступа к COM-порту, поэтому прошивка по USB
организуется через агент на компьютере пользователя:
  1. Веб-интерфейс создаёт задачу на прошивку (POST /api/devices/{id}/firmware/usb/flash)
     — задача кладётся в файл-очередь под FIRMWARE_DIR/jobs/pending.
  2. Агент (usb-flasher/flasher.py) опрашивает GET /api/usb-flash/pending,
     скачивает прошивку и прошивает устройство esptool.py.
  3. Агент отсылает результат POST /api/usb-flash/{job_id}/result.

Альтернатива без агента — Web Serial API (Chrome/Edge) напрямую из браузера;
реализация оставлена на усмотрение интегратора (см. README).
"""

import json
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import DbSession, CurrentUser
from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.device import Device

router = APIRouter(tags=["usb-flash"])

JOBS_DIR = Path(settings.FIRMWARE_DIR) / "jobs"
PENDING_DIR = JOBS_DIR / "pending"
RESULTS_DIR = JOBS_DIR / "results"


def _ensure_dirs():
    PENDING_DIR.mkdir(parents=True, exist_ok=True)
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)


def _get_user_device(db: Session, device_id: str, owner_id: str) -> Device:
    device = db.query(Device).filter(Device.id == device_id).first()
    if not device:
        raise HTTPException(status_code=404, detail="Устройство не найдено")
    if device.owner_id != owner_id:
        raise HTTPException(status_code=403, detail="Нет доступа к этому устройству")
    return device


@router.post("/devices/{device_id}/firmware/usb/flash")
def create_usb_flash_job(
    device_id: str,
    payload: dict,  # {"port": "COM3", "baud": 115200}
    current_user: CurrentUser,
    db: Session = Depends(get_db),
):
    """Создать задачу на прошивку через USB-агент."""
    _get_user_device(db, device_id, current_user.id)

    device = db.query(Device).filter(Device.id == device_id).first()
    if not device.firmware_file or not Path(device.firmware_file).is_file():
        raise HTTPException(status_code=400, detail="Прошивка не загружена на сервер")

    _ensure_dirs()
    job_id = str(uuid.uuid4())
    job = {
        "id": job_id,
        "device_id": str(device.id),
        "device_token": device.device_token,
        "port": payload.get("port", "/dev/ttyUSB0"),
        "baud": int(payload.get("baud", 115200)),
        "firmware_file": device.firmware_file,
        "firmware_url": (
            f"{settings.BACKEND_URL.rstrip('/')}"
            f"{settings.API_V1_STR}/firmware/{device.device_token}/firmware.bin"
        ),
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    with (PENDING_DIR / f"{job_id}.json").open("w", encoding="utf-8") as f:
        json.dump(job, f, ensure_ascii=False, indent=2)

    return {"job_id": job_id, "status": "pending"}


@router.get("/usb-flash/pending")
def list_pending_usb_jobs():
    """Агент опрашивает этот эндпоинт: задачи со статусом pending."""
    _ensure_dirs()
    jobs = []
    for path in sorted(PENDING_DIR.glob("*.json")):
        with path.open(encoding="utf-8") as f:
            jobs.append(json.load(f))
    return jobs


@router.post("/usb-flash/{job_id}/result")
def report_usb_flash_result(job_id: str, payload: dict):  # {"status":"success"|"failed","message":"..."}
    """Агент сообщает результат прошивки."""
    _ensure_dirs()
    result = {
        "job_id": job_id,
        "status": payload.get("status", "unknown"),
        "message": payload.get("message", ""),
        "finished_at": datetime.now(timezone.utc).isoformat(),
    }
    with (RESULTS_DIR / f"{job_id}.json").open("w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    # Убираем задачу из очереди pending
    pending_path = PENDING_DIR / f"{job_id}.json"
    if pending_path.exists():
        pending_path.unlink()
    return result
