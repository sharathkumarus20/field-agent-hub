"""Trip-assignment model.

An *assignment* is a piece of work an admin hands to a field agent (uploaded in
bulk from Excel or assigned individually). It is intentionally a SEPARATE table
from ``trips`` so the existing trip lifecycle (create -> start -> end) is left
completely untouched. When an agent opens an assignment and creates a trip from
it, the assignment is linked to the resulting trip and marked STARTED.
"""
from __future__ import annotations

import datetime as dt
import enum

from sqlalchemy import DateTime, Float, ForeignKey, String
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDMixin


class AssignmentStatus(str, enum.Enum):
    # Uploaded/created but not yet tied to a specific agent.
    PENDING = "PENDING"
    # Assigned to an agent; awaiting the agent to start it.
    ASSIGNED = "ASSIGNED"
    # The agent has created/started a trip from this assignment.
    STARTED = "STARTED"
    # The agent has ended the trip linked to this assignment.
    COMPLETED = "COMPLETED"
    # Cancelled by an admin.
    CANCELLED = "CANCELLED"


class TripAssignment(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "trip_assignments"

    branch_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("branches.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    # Nullable: a row uploaded without a (valid) agent sits in the branch pool
    # until an admin assigns it.
    employee_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("field_employees.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    customer_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    destination_text: Mapped[str] = mapped_column(String(500), nullable=False)
    destination_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    destination_lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    status: Mapped[AssignmentStatus] = mapped_column(
        SAEnum(AssignmentStatus, name="assignment_status"),
        default=AssignmentStatus.PENDING,
        nullable=False,
        index=True,
    )
    # Set once an agent creates a trip from this assignment.
    trip_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("trips.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_by: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("admins.id", ondelete="SET NULL"), nullable=True
    )
    assigned_at: Mapped[dt.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    started_at: Mapped[dt.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    branch = relationship("Branch", lazy="joined")
    employee = relationship("FieldEmployee", lazy="joined")
