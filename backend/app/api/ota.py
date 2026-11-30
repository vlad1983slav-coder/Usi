"""OTA-обновление по Wi-Fi: триггер на устройство через MQTT."""

import json
from pathlib import Path
from sqlalchemy.orm import Session

from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import CurrentUser
from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.device import Device
from app.schemas.device import OTATriggerIn, OTATriggerOut
from app.services.mqtt_service import mqtt_service

router = APIRouter(prefix="/devices", tags=["ota"])


def _get_user_device(db: Session, device_id: str, owner_id: str) -> Device:

    device = db.query(Device).filter(Device.id == device_id).first()
    if not device:
        raise HTTPException(status_code=404, detail="Устройство не найдено")
    if device.owner_id != owner_id:
        raise HTTPException(status_code=403, detail="Нет доступа к этому устройству")
    return device


@router.post("/{device_id}/ota/trigger", response_model=OTATriggerOut)
def trigger_ota(
    device_id: str,
    current_user: CurrentUser,
    payload: OTATriggerIn = OTATriggerIn(),
    db: Session = Depends(get_db),
):
    """Команда устройству обновить прошивку по воздуху (OTA).

    Публикует в топик device/<token>/command JSON:
    {"cmd":"ota","url":"<ссылка на прошивку>","version":"..."}
    Устройство скачивает файл по HTTP и прошивает себя (Update.h).
    """
    device = _get_user_device(db, device_id, current_user.id)

    if not device.firmware_file:
        raise HTTPException(status_code=400, detail="Прошивка не загружена на сервер")
    if not Path(device.firmware_file).is_file():
        raise HTTPException(status_code=400, detail="Файл прошивки не найден на сервере")

    url = (
        f"{settings.BACKEND_URL.rstrip('/')}"
        f"{settings.API_V1_STR}/firmware/{device.device_token}/firmware.bin"
    )
    version = payload.version or device.firmware_version or "1.0.0"

    command = {"cmd": "ota", "url": url, "version": version}
    topic = f"device/{device.device_token}/command"
    mqtt_service.publish(topic, command, qos=1)

    return OTATriggerOut(status="command_sent", topic=topic, command=command)
