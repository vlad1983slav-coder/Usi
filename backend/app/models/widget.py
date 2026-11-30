"""Модель виджета на дашборде устройства."""

import uuid
import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class Widget(Base):
    __tablename__ = "widgets"

    id: Mapped[str] = mapped_column(sa.String(36), primary_key=True, default=_uuid)
    device_id: Mapped[str] = mapped_column(sa.String(36), sa.ForeignKey("devices.id", ondelete="CASCADE"), nullable=False)
    # Тип виджта: button | slider | chart | indicator
    type: Mapped[str] = mapped_column(sa.String(50), nullable=False)
    # JSON-конфигурация: pin/virtual_pin, цвета, min/max, подписи и т.п.
    config: Mapped[dict] = mapped_column(sa.JSON(), nullable=True)
    position_x: Mapped[int] = mapped_column(sa.Integer(), server_default="0", nullable=False)
    position_y: Mapped[int] = mapped_column(sa.Integer(), server_default="0", nullable=False)
    width: Mapped[int] = mapped_column(sa.Integer(), server_default="140", nullable=False)
    height: Mapped[int] = mapped_column(sa.Integer(), server_default="100", nullable=False)
    z_index: Mapped[int] = mapped_column(sa.Integer(), server_default="0", nullable=False)
    created_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True)

    device: Mapped["Device"] = relationship(back_populates="widgets")

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Widget id={self.id} type={self.type} device={self.device_id}>"
