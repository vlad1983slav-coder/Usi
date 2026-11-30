"""Модель устройства (ESP32 / ESP8266 и т.п.)."""

import uuid
import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class Device(Base):
    __tablename__ = "devices"

    id: Mapped[str] = mapped_column(sa.String(36), primary_key=True, default=_uuid)
    owner_id: Mapped[str] = mapped_column(sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(sa.String(200), nullable=False)
    # Уникальный токен авторизации устройства (используется в MQTT-топиках)
    device_token: Mapped[str] = mapped_column(sa.String(255), unique=True, index=True, default=_uuid)
    last_seen: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), nullable=True)
    firmware_version: Mapped[str] = mapped_column(sa.String(100), nullable=True)
    # Путь к загруженному на сервер бинарнику прошивки для этого устройства
    firmware_file: Mapped[str] = mapped_column(sa.String(500), nullable=True)
    online: Mapped[bool] = mapped_column(sa.Boolean(), server_default=sa.text("false"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True
    )

    owner: Mapped["User"] = relationship(back_populates="devices")
    widgets: Mapped[list["Widget"]] = relationship(
        back_populates="device", cascade="all, delete-orphan", order_by="Widget.z_index"
    )

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Device id={self.id} name={self.name} token={self.device_token}>"
