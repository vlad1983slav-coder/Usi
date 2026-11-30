"""Загрузка и отдача бинарников прошивки (OTA)."""

import os
import shutil
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import DbSession, CurrentUser
from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.device import Device
from app.schemas.device import FirmwareUploadOut

router = APIRouter(tags=["firmware"])

ALLOWED_EXTENSIONS = {".bin", ".hex"}


def _get_user_device(db: Session, device_id: str, owner_id: str) -> Device:
    device = db.query(Device).filter(Device.id == device_id).first()
    if not device:
        raise HTTPException(status_code=404, detail="Устройство не найдено")
    if device.owner_id != owner_id:
        raise HTTPException(status_code=403, detail="Нет доступа к этому устройству")
    return device


def _device_firmware_dir(device_id: str) -> Path:
    directory = Path(settings.FIRMWARE_DIR) / str(device_id)
    directory.mkdir(parents=True, exist_ok=True)
    return directory


@router.post(
    "/devices/{device_id}/firmware/upload",
    response_model=FirmwareUploadOut,
    status_code=status.HTTP_201_CREATED,
)
async def upload_firmware(
    device_id: str,
    current_user: CurrentUser,
    db: DbSession,
    file: UploadFile = File(...),
):
    """Загрузить бинарник прошивки (.bin / .hex) для устройства.

    Файл сохраняется на сервер в static/firmware/<device_id>/firmware.bin.
    Возвращается URL, по которому устройство сможет скачать прошивку при
    получении MQTT-команды OTA.
    """
    _get_user_device(db, device_id, current_user.id)

    ext = os.path.splitext(file.filename or "firmware")[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Разрешены только файлы .bin и .hex")

    directory = _device_firmware_dir(device_id)
    target = directory / f"firmware{ext}"
    with target.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # Запоминаем путь к прошивке в карточке устройства
    device = db.query(Device).filter(Device.id == device_id).first()
    device.firmware_file = str(target)
    db.commit()

    url = (
        f"{settings.BACKEND_URL.rstrip('/')}"
        f"{settings.API_V1_STR}/firmware/{device.device_token}/firmware{ext}"
    )
    return FirmwareUploadOut(url=url, device_id=str(device.id))


@router.get("/firmware/{device_token}/{filename}")
def download_firmware(
    device_token: str,
    filename: str,
    db: Session = Depends(get_db),
):
    """Скачать прошивку по токену устройства.

    Используется ESP32 при OTA-обновлении. Аутентификация по device_token —
    токен секретен и передаётся только по HTTPS (в продакшене за Nginx + TLS
    или через signé URL с ограниченным временем жизни).
    """
    device = db.query(Device).filter(Device.device_token == device_token).first()
    if not device:
        raise HTTPException(status_code=404, detail="Устройство не найдено")

    expected = Path(settings.FIRMWARE_DIR) / str(device.id) / filename
    if not expected.is_file():
        if device.firmware_file and Path(device.firmware_file).is_file():
            expected = Path(device.firmware_file)
        else:
            raise HTTPException(status_code=404, detail="Прошивка не загружена")

    return FileResponse(
        path=str(expected),
        media_type="application/octet-stream",
        headers={
            "X-Firmware-Device": str(device.id),
            "X-Firmware-Version": device.firmware_version or "",
        },
    )
