import os
from datetime import date, datetime

from sqlalchemy import (
    URL, BigInteger, CheckConstraint, ForeignKey, ForeignKeyConstraint, String,
    UniqueConstraint, create_engine,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column

engine = create_engine(
    URL.create("mysql+pymysql", username="submanager", password=os.environ["DB_PASSWORD"],
               host="db", database="submanager", query={"charset": "utf8mb4"}),
    pool_pre_ping=True, hide_parameters=True,
)


def database():
    with Session(engine, expire_on_commit=False) as session:
        yield session


class Base(DeclarativeBase):
    pass


class Account(Base):
    __tablename__ = "accounts"
    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(100, collation="utf8mb4_bin"), unique=True)
    name: Mapped[str] = mapped_column(String(80))
    surname: Mapped[str] = mapped_column(String(80))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20))
    active: Mapped[bool] = mapped_column(default=True)


class Login(Base):
    __tablename__ = "sessions"
    digest: Mapped[str] = mapped_column(String(64), primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id"))
    created: Mapped[datetime]
    last_seen: Mapped[datetime]


class Category(Base):
    __tablename__ = "categories"
    id: Mapped[int] = mapped_column(primary_key=True)
    owner: Mapped[int] = mapped_column(ForeignKey("accounts.id"))
    name: Mapped[str] = mapped_column(String(60))
    fallback: Mapped[bool] = mapped_column(default=False)
    __table_args__ = (
        UniqueConstraint("owner", "name"),
        UniqueConstraint("owner", "id"),
    )


class Subscription(Base):
    __tablename__ = "subscriptions"
    id: Mapped[int] = mapped_column(primary_key=True)
    owner: Mapped[int] = mapped_column(ForeignKey("accounts.id"))
    category_id: Mapped[int]
    service: Mapped[str] = mapped_column(String(120))
    cents: Mapped[int] = mapped_column(BigInteger)
    cadence: Mapped[str] = mapped_column(String(10))
    day: Mapped[int]
    month: Mapped[int | None]
    first: Mapped[date]
    cancelled: Mapped[date | None]
    website: Mapped[str | None] = mapped_column(String(1024))
    notes: Mapped[str] = mapped_column(String(2000), default="")
    __table_args__ = (
        ForeignKeyConstraint(["owner", "category_id"], ["categories.owner", "categories.id"]),
        CheckConstraint("cents > 0 AND day BETWEEN 1 AND 31"),
        CheckConstraint("(cadence='monthly' AND month IS NULL) OR "
                        "(cadence='yearly' AND month IS NOT NULL AND month BETWEEN 1 AND 12)"),
    )
