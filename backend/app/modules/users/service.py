"""Business logic for branches and field employees."""
from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.users.models import Branch, FieldEmployee
from app.modules.users.schemas import EmployeeCreate, EmployeeUpdate


def normalize_phone(phone: str) -> str:
    return phone.strip().replace(" ", "")


def create_branch(db: Session, name: str) -> Branch:
    name = name.strip()
    existing = db.scalar(select(Branch).where(Branch.name == name))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A branch with this name already exists",
        )
    branch = Branch(name=name)
    db.add(branch)
    db.commit()
    db.refresh(branch)
    return branch


def list_branches(db: Session) -> list[Branch]:
    return list(db.scalars(select(Branch).order_by(Branch.name)).all())


def get_branch(db: Session, branch_id: str) -> Branch:
    branch = db.get(Branch, branch_id)
    if branch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Branch not found"
        )
    return branch


def create_employee(
    db: Session, admin_id: str, data: EmployeeCreate
) -> FieldEmployee:
    phone = normalize_phone(data.phone_number)
    get_branch(db, data.branch_id)  # 404 if branch missing
    existing = db.scalar(
        select(FieldEmployee).where(FieldEmployee.phone_number == phone)
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An employee with this phone number already exists",
        )
    employee = FieldEmployee(
        name=data.name.strip(),
        phone_number=phone,
        branch_id=data.branch_id,
        created_by=admin_id,
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def update_employee(
    db: Session, employee_id: str, data: EmployeeUpdate
) -> FieldEmployee:
    employee = get_employee(db, employee_id)

    if data.branch_id is not None:
        get_branch(db, data.branch_id)  # 404 if branch missing
        employee.branch_id = data.branch_id

    if data.phone_number is not None:
        phone = normalize_phone(data.phone_number)
        existing = db.scalar(
            select(FieldEmployee).where(
                FieldEmployee.phone_number == phone,
                FieldEmployee.id != employee_id,
            )
        )
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An employee with this phone number already exists",
            )
        employee.phone_number = phone

    if data.name is not None:
        employee.name = data.name.strip()

    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def list_employees(
    db: Session, branch_id: str | None = None
) -> list[FieldEmployee]:
    stmt = select(FieldEmployee).order_by(FieldEmployee.name)
    if branch_id:
        stmt = stmt.where(FieldEmployee.branch_id == branch_id)
    return list(db.scalars(stmt).all())


def get_employee(db: Session, employee_id: str) -> FieldEmployee:
    employee = db.get(FieldEmployee, employee_id)
    if employee is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found"
        )
    return employee
