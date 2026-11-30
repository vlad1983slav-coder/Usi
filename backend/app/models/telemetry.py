"""Модель телеметрии — значения, отправленные устройством."""

import uuid
import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column
from datetime import datetime

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class Telemetry(Base):
    __tablename__ = "telemetry"

    id: Mapped[str] = mapped_column(sa.String(36), primary_key=True, default=_uuid)
    device_id: Mapped[str] = mapped_column(sa.String(36), sa.ForeignKey("devices.id", ondelete="CASCADE"), nullable=False)
    widget_id: Mapped[str] = mapped_column(sa.String(36), sa.ForeignKey("widgets.id", ondelete="SET NULL"), nullable=True)
    # Значение хранится как строка (число, "0"/"1", строка и т.п.)
    value: Mapped[str] = mapped_column(sa.String(500), nullable=False)
    timestamp: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True)

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Telemetry device={self.device_id} value={self.value}>"
