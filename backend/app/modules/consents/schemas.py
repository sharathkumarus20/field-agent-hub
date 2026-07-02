"""Schemas for consent records and admin configuration."""
from __future__ import annotations

import datetime as dt

from pydantic import BaseModel, ConfigDict, Field

from app.modules.consents.models import ConsentType


class ConfigurationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    consent_interval_days: int
    updated_at: dt.datetime | None = None


class ConfigurationUpdate(BaseModel):
    # 0 is a sentinel meaning "re-prompt on every login" (no time window);
    # 1..3650 is a fixed number of days between re-consent prompts.
    consent_interval_days: int = Field(ge=0, le=3650)


class ConsentStatus(BaseModel):
    required: bool
    interval_days: int
    types_needed: list[str]
    dpdp_granted_at: dt.datetime | None = None
    sim_granted_at: dt.datetime | None = None


class ConsentSubmit(BaseModel):
    dpdp: bool
    sim_tracking: bool


class ConsentRecordRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    consent_type: ConsentType
    granted: bool
    created_at: dt.datetime
