"""Схемы телеметрии."""

from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class TelemetryOut(BaseModel):
    id: str
    device_id: str
    widget_id: Optional[str] = None
    value: str
    timestamp: datetime

    class Config:
        from_attributes = True
