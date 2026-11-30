"""Схемы виджетов."""

from pydantic import BaseModel
from typing import Any, List, Optional


class WidgetBase(BaseModel):
    type: str
    config: dict[str, Any] = {}
    position_x: int = 0
    position_y: int = 0
    width: int = 140
    height: int = 100
    z_index: int = 0


class WidgetCreate(WidgetBase):
    pass


class WidgetOut(WidgetBase):
    id: str
    device_id: str

    class Config:
        from_attributes = True


class WidgetsIn(BaseModel):
    widgets: List[WidgetCreate]
