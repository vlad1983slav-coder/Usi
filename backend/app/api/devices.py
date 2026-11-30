"""Устройства: список, создание, команды, телеметрия, логи."""

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import DbSession, CurrentUser
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.device import Device
from app.models.telemetry import Telemetry
from app.schemas.device import (
    CommandIn,
    DeviceCreate,
    DeviceDetail,
    DeviceOut,
    OTATriggerIn,
    OTATriggerOut,
)
from app.services.mqtt_service import mqtt_service

router = APIRouter(prefix="/devices", tags=["devices"])


def _get_user_device(db: Session, device_id: str, owner_id: str) -> Device:
    device = (
        db.query(Device)
        .options(joinedload(Device.widgets))
        .filter(Device.id == device_id)
        .first()
    )
    if not device:
        raise HTTPException(status_code=404, detail="Устройство не найдено")
    if device.owner_id != owner_id:
        raise HTTPException(status_code=403, detail="Нет доступа к этому устройству")
    return device


@router.get("", response_model=list[DeviceOut])
def list_devices(db: DbSession, current_user: CurrentUser):
    """Список устройств текущего пользователя."""
    return (
        db.query(Device)
        .filter(Device.owner_id == current_user.id)
        .order_by(Device.created_at.desc())
        .all()
    )


@router.post("", response_model=DeviceOut, status_code=status.HTTP_201_CREATED)
def create_device(payload: DeviceCreate, db: DbSession, current_user: CurrentUser):
    """Зарегистрировать новое устройство (сгенерировать device_token)."""
    device = Device(owner_id=current_user.id, name=payload.name, device_token=str(uuid.uuid4()))
    db.add(device)
    db.commit()
    db.refresh(device)
    return device


@router.get("/{device_id}", response_model=DeviceDetail)
def get_device(device_id: str, db: DbSession, current_user: CurrentUser):
    """Информация об устройстве вместе с конфигурацией виджетов."""
    device = _get_user_device(db, device_id, current_user.id)
    return device


@router.post("/{device_id}/command")
def send_command(device_id: str, payload: CommandIn, db: DbSession, current_user: CurrentUser):
    """Отослать команду устройству через MQTT: device/<token>/command.

    Прошивка на устройстве парсит JSON {"pin": "...", "value": ...} и
    управляет соответствующим пином / виртуальным пином.
    """
    device = _get_user_device(db, device_id, current_user.id)
    topic = f"device/{device.device_token}/command"
    mqtt_service.publish(topic, {"pin": payload.pin, "value": payload.value}, qos=1)
    return {"status": "sent", "topic": topic, "command": {"pin": payload.pin, "value": payload.value}}


@router.get("/{device_id}/telemetry")
def get_telemetry(
    device_id: str,
    current_user: CurrentUser,
    db: Session = Depends(get_db),
    widget_id: Optional[str] = None,
    limit: int = 100,
):
    """История телеметрии устройства (последние N записей)."""
    _get_user_device(db, device_id, current_user.id)
    query = db.query(Telemetry).filter(Telemetry.device_id == device_id)
    if widget_id:
        query = query.filter(Telemetry.widget_id == widget_id)
    rows = query.order_by(Telemetry.timestamp.desc()).limit(limit).all()
    return [
        {
            "id": r.id,
            "widget_id": r.widget_id,
            "value": r.value,
            "timestamp": r.timestamp.isoformat() if r.timestamp else None,
        }
        for r in rows
    ]


@router.get("/{device_id}/logs")
def get_logs(
    device_id: str,
    current_user: CurrentUser,
    db: Session = Depends(get_db),
):
    """Отладочные логи устройства (последние строки, собранные MQTT-сервисом)."""
    device = _get_user_device(db, device_id, current_user.id)
    return {"device_id": device.id, "logs": mqtt_service.get_logs(device.device_token)}
