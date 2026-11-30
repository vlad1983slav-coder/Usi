"""Зависимости FastAPI (сессия БД, текущий пользователь)."""

from typing import Annotated

from fastapi import Depends
from sqlalchemy.orm import Session

from app.core.database import SessionLocal, get_db
from app.core.security import get_current_user


def get_db_session():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Псевдонимы для краткости в роутерах
DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated["User", Depends(get_current_user)]
