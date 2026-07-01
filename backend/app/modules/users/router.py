"""Routes for branches, employees, and employee self-profile."""
from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.deps import get_current_admin, get_current_employee
from app.db.session import get_db
from app.modules.auth.models import Admin
from app.modules.users import service
from app.modules.users.models import FieldEmployee
from app.modules.users.schemas import (
    BranchCreate,
    BranchRead,
    EmployeeCreate,
    EmployeeRead,
    EmployeeUpdate,
)

router = APIRouter(tags=["users"])


@router.post(
    "/branches", response_model=BranchRead, status_code=status.HTTP_201_CREATED
)
def create_branch(
    payload: BranchCreate,
    _: Admin = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return service.create_branch(db, payload.name)


@router.get("/branches", response_model=list[BranchRead])
def list_branches(
    _: Admin = Depends(get_current_admin), db: Session = Depends(get_db)
):
    return service.list_branches(db)


@router.post(
    "/employees", response_model=EmployeeRead, status_code=status.HTTP_201_CREATED
)
def create_employee(
    payload: EmployeeCreate,
    admin: Admin = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return service.create_employee(db, admin.id, payload)


@router.get("/employees", response_model=list[EmployeeRead])
def list_employees(
    branch_id: str | None = None,
    _: Admin = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return service.list_employees(db, branch_id)


@router.get("/employees/{employee_id}", response_model=EmployeeRead)
def get_employee(
    employee_id: str,
    _: Admin = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return service.get_employee(db, employee_id)


@router.patch("/employees/{employee_id}", response_model=EmployeeRead)
def update_employee(
    employee_id: str,
    payload: EmployeeUpdate,
    _: Admin = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return service.update_employee(db, employee_id, payload)


@router.get("/me", response_model=EmployeeRead)
def read_me(employee: FieldEmployee = Depends(get_current_employee)):
    return employee
