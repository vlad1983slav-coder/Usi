"""Настройка подключения к БД (SQLAlchemy + Alembic)."""

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, declarative_base, sessionmaker

from app.core.config import settings

# create_engine: для SQLite нужны особые connect_args, для PostgreSQL — нет
connect_args = {"check_same_thread": False} if settings.DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(
    settings.DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    """FastAPI-dependency: открыть сессию БД на время запроса."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
