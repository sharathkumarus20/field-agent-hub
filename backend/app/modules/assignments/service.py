"""Business logic for trip assignments."""
from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.base import utcnow
from app.modules.assignments.excel import ExcelParseError, parse_assignments_xlsx
from app.modules.assignments.models import AssignmentStatus, TripAssignment
from app.modules.assignments.schemas import UploadResult, UploadRowError
from app.modules.trips.geocoding import geocoding_client
from app.modules.users.models import Branch, FieldEmployee


def upload_assignments(
    db: Session, admin_id: str, content: bytes
) -> UploadResult:
    """Parse an uploaded Excel and create assignments.

    Each row resolves its branch (required) and, if provided, its agent — which
    must belong to that branch. Rows whose agent resolves uniquely within the
    branch are ASSIGNED; rows with no agent, an unknown agent, or an ambiguous
    agent land in the branch pool as PENDING (the latter two also emit a per-row
    warning). Only a missing/invalid branch or destination skips the row. Per-row
    problems are collected without aborting the upload; a fully unreadable file
    raises a 400.
    """
    try:
        rows = parse_assignments_xlsx(content)
    except ExcelParseError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc

    # Preload branches and employees so per-row resolution is in-memory.
    branches = list(db.scalars(select(Branch)).all())
    branch_by_name: dict[str, Branch] = {b.name.strip().lower(): b for b in branches}

    employees = list(db.scalars(select(FieldEmployee)).all())
    # branch_id -> lower(name) -> list of employees (list detects ambiguity)
    emp_by_branch: dict[str, dict[str, list[FieldEmployee]]] = {}
    for emp in employees:
        emp_by_branch.setdefault(emp.branch_id, {}).setdefault(
            emp.name.strip().lower(), []
        ).append(emp)

    errors: list[UploadRowError] = []
    to_create: list[TripAssignment] = []
    assigned = 0
    pending = 0

    for row in rows:
        if not row.branch:
            errors.append(UploadRowError(row=row.row_number, message="Branch Name is required."))
            continue
        if not row.destination:
            errors.append(
                UploadRowError(
                    row=row.row_number, message="Destination Location is required."
                )
            )
            continue

        branch = branch_by_name.get(row.branch.strip().lower())
        if branch is None:
            errors.append(
                UploadRowError(
                    row=row.row_number,
                    message=f"Branch '{row.branch}' does not exist.",
                )
            )
            continue

        # An unknown or ambiguous agent name is NOT fatal: the row is still
        # imported into the branch pool as PENDING (so an admin can assign it
        # manually), and we surface a per-row warning explaining why it wasn't
        # auto-assigned. Only a missing/invalid branch or destination hard-fails.
        employee: FieldEmployee | None = None
        if row.agent:
            candidates = emp_by_branch.get(branch.id, {}).get(
                row.agent.strip().lower(), []
            )
            if not candidates:
                errors.append(
                    UploadRowError(
                        row=row.row_number,
                        message=(
                            f"Agent '{row.agent}' is not in branch '{branch.name}'. "
                            "Added to the branch pool for manual assignment."
                        ),
                    )
                )
            elif len(candidates) > 1:
                errors.append(
                    UploadRowError(
                        row=row.row_number,
                        message=(
                            f"Agent '{row.agent}' is ambiguous in branch "
                            f"'{branch.name}' (multiple matches). Added to the "
                            "branch pool for manual assignment."
                        ),
                    )
                )
            else:
                employee = candidates[0]

        # Best-effort geocode of the destination (never fatal).
        lat = lng = None
        coords = geocoding_client.geocode(row.destination)
        if coords is not None:
            lat = coords["lat"]
            lng = coords["lng"]

        assignment = TripAssignment(
            branch_id=branch.id,
            employee_id=employee.id if employee else None,
            customer_name=row.customer or None,
            destination_text=row.destination,
            destination_lat=lat,
            destination_lng=lng,
            status=AssignmentStatus.ASSIGNED if employee else AssignmentStatus.PENDING,
            assigned_at=utcnow() if employee else None,
            created_by=admin_id,
        )
        to_create.append(assignment)
        if employee:
            assigned += 1
        else:
            pending += 1

    if to_create:
        db.add_all(to_create)
        db.commit()

    return UploadResult(
        total_rows=len(rows),
        created=len(to_create),
        assigned=assigned,
        pending=pending,
        errors=errors,
    )


def list_assignments(
    db: Session,
    branch_id: str | None = None,
    assignment_status: AssignmentStatus | None = None,
) -> list[TripAssignment]:
    stmt = select(TripAssignment).order_by(TripAssignment.created_at.desc())
    if branch_id:
        stmt = stmt.where(TripAssignment.branch_id == branch_id)
    if assignment_status is not None:
        stmt = stmt.where(TripAssignment.status == assignment_status)
    return list(db.scalars(stmt).all())


def get_assignment(db: Session, assignment_id: str) -> TripAssignment:
    assignment = db.get(TripAssignment, assignment_id)
    if assignment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found"
        )
    return assignment


def assign_to_employee(
    db: Session, assignment_id: str, employee_id: str
) -> TripAssignment:
    assignment = get_assignment(db, assignment_id)
    if assignment.status in (
        AssignmentStatus.STARTED,
        AssignmentStatus.COMPLETED,
        AssignmentStatus.CANCELLED,
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot reassign an assignment that is {assignment.status.value}.",
        )

    employee = db.get(FieldEmployee, employee_id)
    if employee is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found"
        )
    # Cross-branch guard: an assignment can only go to an agent of its branch.
    if employee.branch_id != assignment.branch_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This agent belongs to a different branch and cannot be assigned this trip.",
        )

    assignment.employee_id = employee.id
    assignment.status = AssignmentStatus.ASSIGNED
    assignment.assigned_at = utcnow()
    db.add(assignment)
    db.commit()
    db.refresh(assignment)
    return assignment


def cancel_assignment(db: Session, assignment_id: str) -> TripAssignment:
    assignment = get_assignment(db, assignment_id)
    if assignment.status == AssignmentStatus.STARTED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot cancel an assignment the agent has already started.",
        )
    if assignment.status == AssignmentStatus.COMPLETED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot cancel an assignment whose trip is already completed.",
        )
    assignment.status = AssignmentStatus.CANCELLED
    assignment.employee_id = None
    db.add(assignment)
    db.commit()
    db.refresh(assignment)
    return assignment


def list_my_assignments(db: Session, employee_id: str) -> list[TripAssignment]:
    """Assignments waiting for THIS agent to start (not yet turned into trips)."""
    stmt = (
        select(TripAssignment)
        .where(
            TripAssignment.employee_id == employee_id,
            TripAssignment.status == AssignmentStatus.ASSIGNED,
        )
        .order_by(TripAssignment.created_at.desc())
    )
    return list(db.scalars(stmt).all())
