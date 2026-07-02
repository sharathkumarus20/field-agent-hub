"""Routes for trip assignments (admin management + agent's assigned trips)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.deps import get_current_admin, get_current_employee
from app.modules.assignments import service
from app.modules.assignments.excel import build_template_xlsx
from app.modules.assignments.models import AssignmentStatus
from app.modules.assignments.schemas import (
    AssignmentAssign,
    AssignmentRead,
    UploadResult,
)
from app.modules.auth.models import Admin
from app.modules.users.models import FieldEmployee

router = APIRouter(tags=["assignments"])


# --- Admin: bulk upload + management ---
@router.get("/assignments/template")
def download_template(_: Admin = Depends(get_current_admin)):
    """Download a ready-to-fill .xlsx template with example rows."""
    content = build_template_xlsx()
    return Response(
        content=content,
        media_type=(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        ),
        headers={
            "Content-Disposition": (
                'attachment; filename="trip-assignments-template.xlsx"'
            )
        },
    )


@router.post(
    "/assignments/upload",
    response_model=UploadResult,
    status_code=status.HTTP_201_CREATED,
)
async def upload_assignments(
    file: UploadFile = File(...),
    admin: Admin = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    content = await file.read()
    return service.upload_assignments(db, admin.id, content)


@router.get("/assignments", response_model=list[AssignmentRead])
def list_assignments(
    branch_id: str | None = None,
    assignment_status: AssignmentStatus | None = None,
    _: Admin = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return service.list_assignments(db, branch_id, assignment_status)


@router.post("/assignments/{assignment_id}/assign", response_model=AssignmentRead)
def assign_assignment(
    assignment_id: str,
    payload: AssignmentAssign,
    _: Admin = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return service.assign_to_employee(db, assignment_id, payload.employee_id)


@router.post("/assignments/{assignment_id}/cancel", response_model=AssignmentRead)
def cancel_assignment(
    assignment_id: str,
    _: Admin = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return service.cancel_assignment(db, assignment_id)


# --- Agent: my assigned trips ---
@router.get("/me/assignments", response_model=list[AssignmentRead])
def list_my_assignments(
    employee: FieldEmployee = Depends(get_current_employee),
    db: Session = Depends(get_db),
):
    return service.list_my_assignments(db, employee.id)
