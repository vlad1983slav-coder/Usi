"""Схемы устройства."""

from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class DeviceCreate(BaseModel):
    name: str


class DeviceBase(BaseModel):
    name: str
    device_token: str
    online: bool
    last_seen: Optional[datetime] = None
    firmware_version: Optional[str] = None

    class Config:
        from_attributes = True


class DeviceOut(DeviceBase):
    id: str


class DeviceDetail(DeviceOut):
    widgets: List["WidgetOut"] = []


class CommandIn(BaseModel):
    pin: str
    value: int | bool


class OTATriggerIn(BaseModel):
    version: Optional[str] = None
    url: Optional[str] = None  # если не указан — используется загруженный на сервер бинарник


class OTATriggerOut(BaseModel):
    status: str
    topic: str
    command: dict


class FirmwareUploadOut(BaseModel):
    url: str
    device_id: str


class UsbFlashIn(BaseModel):
    port: str
    baud: int = 115200
