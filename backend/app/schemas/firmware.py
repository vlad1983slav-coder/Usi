"""Схемы прошивок / OTA."""

from pydantic import BaseModel


class UsbFlashResult(BaseModel):
    job_id: str
    status: str  # success | failed
    message: Optional[str] = None

    class Config:
        from_attributes = True
