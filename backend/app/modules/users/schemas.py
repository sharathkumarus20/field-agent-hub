"""Pydantic schemas for branches and field employees."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class BranchCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)


class BranchRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str


class EmployeeCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    phone_number: str = Field(min_length=6, max_length=20)
    branch_id: str


class EmployeeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    phone_number: str | None = Field(default=None, min_length=6, max_length=20)
    branch_id: str | None = None


class EmployeeRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    phone_number: str
    branch_id: str
    is_active: bool
    branch: BranchRead | None = None
