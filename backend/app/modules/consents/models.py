"""Consent records (DPDP, SIM tracking) and the singleton configuration row."""
from __future__ import annotations

import datetime as dt
import enum

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDMixin, utcnow


class ConsentType(str, enum.Enum):
    DPDP = "DPDP"
    SIM_TRACKING = "SIM_TRACKING"


class Consent(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "consents"

    employee_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("field_employees.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    consent_type: Mapped[ConsentType] = mapped_column(
        SAEnum(ConsentType, name="consent_type"), nullable=False
    )
    granted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class Configuration(UUIDMixin, TimestampMixin, Base):
    """Singleton row holding admin-tunable settings."""

    __tablename__ = "configurations"

    consent_interval_days: Mapped[int] = mapped_column(
        Integer, nullable=False, default=30
    )
    updated_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )
