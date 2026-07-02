"""Trip and tracking-ping models."""
from __future__ import annotations

import datetime as dt
import enum

from sqlalchemy import DateTime, Float, ForeignKey, String, UniqueConstraint
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDMixin, utcnow


class TripStatus(str, enum.Enum):
    CREATED = "CREATED"
    ACTIVE = "ACTIVE"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class PingSource(str, enum.Enum):
    DEVICE = "DEVICE"
    SIM = "SIM"


class Trip(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "trips"

    employee_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("field_employees.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    mode_of_transport: Mapped[str] = mapped_column(String(50), nullable=False)
    destination_text: Mapped[str] = mapped_column(String(500), nullable=False)
    # Optional customer at the destination, carried over from an admin
    # assignment when the trip was created from one (null for self-created trips).
    customer_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    destination_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    destination_lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    start_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    start_lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    end_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    end_lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    status: Mapped[TripStatus] = mapped_column(
        SAEnum(TripStatus, name="trip_status"),
        default=TripStatus.CREATED,
        nullable=False,
    )
    started_at: Mapped[dt.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    ended_at: Mapped[dt.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    employee = relationship("FieldEmployee", lazy="joined")


class TrackingPing(UUIDMixin, Base):
    __tablename__ = "tracking_pings"
    __table_args__ = (
        # De-duplicate pings re-sent by the client after a lost ack: a given
        # client-generated id may exist at most once per trip. NULLs (legacy /
        # client_id-less pings) are distinct in Postgres, so they're unaffected.
        UniqueConstraint("trip_id", "client_id", name="uq_tracking_pings_trip_client"),
    )

    trip_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("trips.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    # Stable id generated on the device so retries don't double-count points.
    client_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    accuracy: Mapped[float | None] = mapped_column(Float, nullable=True)
    source: Mapped[PingSource] = mapped_column(
        SAEnum(PingSource, name="ping_source"),
        default=PingSource.DEVICE,
        nullable=False,
    )
    recorded_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
