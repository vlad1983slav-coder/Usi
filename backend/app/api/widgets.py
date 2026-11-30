"""Виджеты: получение и сохранение конфигурации интерфейса устройства."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import DbSession, CurrentUser
from app.models.device import Device
from app.models.widget import Widget
from app.schemas.device import DeviceCreate  # reused only for ownership check helper below
from app.schemas.widget import WidgetOut, WidgetsIn

router = APIRouter(prefix="/devices", tags=["widgets"])


def _get_user_device(db, device_id: str, owner_id: str) -> Device:
    device = db.query(Device).filter(Device.id == device_id).first()
    if not device:
        raise HTTPException(status_code=404, detail="Устройство не найдено")
    if device.owner_id != owner_id:
        raise HTTPException(status_code=403, detail="Нет доступа к этому устройству")
    return device


@router.get("/{device_id}/widgets", response_model=list[WidgetOut])
def list_widgets(device_id: str, db: DbSession, current_user: CurrentUser):
    """Конфигурация виджетов устройства (положение, тип, pin, цвета и т.п.)."""
    _get_user_device(db, device_id, current_user.id)
    return (
        db.query(Widget)
        .filter(Widget.device_id == device_id)
        .order_by(Widget.z_index, Widget.position_y, Widget.position_x)
        .all()
    )


@router.post("/{device_id}/widgets", response_model=list[WidgetOut])
def save_widgets(device_id: str, payload: WidgetsIn, db: DbSession, current_user: CurrentUser):
    """Сохранить конфигурацию интерфейса устройства.

    Полная замена: старые виджеты удаляются, создаются новые из тела запроса.
    """
    _get_user_device(db, device_id, current_user.id)

    db.query(Widget).filter(Widget.device_id == device_id).delete()
    db.flush()

    saved = []
    for widget_in in payload.widgets:
        widget = Widget(
            device_id=device_id,
            type=widget_in.type,
            config=widget_in.config,
            position_x=widget_in.position_x,
            position_y=widget_in.position_y,
            width=widget_in.width,
            height=widget_in.height,
            z_index=widget_in.z_index,
        )
        db.add(widget)
        saved.append(widget)
    db.commit()
    for widget in saved:
        db.refresh(widget)
    return saved
