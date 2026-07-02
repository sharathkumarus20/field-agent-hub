"""Consent and configuration business logic."""
from __future__ import annotations

import datetime as dt

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.base import utcnow
from app.modules.consents.models import Configuration, Consent, ConsentType


def get_configuration(db: Session) -> Configuration:
    cfg = db.scalar(select(Configuration))
    if cfg is None:
        cfg = Configuration(
            consent_interval_days=settings.default_consent_interval_days
        )
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


def update_configuration(db: Session, consent_interval_days: int) -> Configuration:
    cfg = get_configuration(db)
    cfg.consent_interval_days = consent_interval_days
    db.add(cfg)
    db.commit()
    db.refresh(cfg)
    return cfg


def _latest_granted(
    db: Session, employee_id: str, consent_type: ConsentType
) -> Consent | None:
    return db.scalar(
        select(Consent)
        .where(
            Consent.employee_id == employee_id,
            Consent.consent_type == consent_type,
            Consent.granted.is_(True),
        )
        .order_by(Consent.created_at.desc())
    )


def get_consent_status(
    db: Session,
    employee_id: str,
    session_started_at: dt.datetime | None = None,
) -> dict:
    cfg = get_configuration(db)
    interval = cfg.consent_interval_days
    now = utcnow()
    if interval <= 0:
        # "Every login" mode: consent must have been granted during the current
        # login session, i.e. at/after the access token was issued. Falls back
        # to `now` (always re-prompt) if the session start is unknown.
        cutoff = session_started_at or now
    else:
        cutoff = now - dt.timedelta(days=interval)

    types_needed: list[str] = []
    granted_at: dict[ConsentType, dt.datetime | None] = {}
    for consent_type in (ConsentType.DPDP, ConsentType.SIM_TRACKING):
        latest = _latest_granted(db, employee_id, consent_type)
        granted_at[consent_type] = latest.created_at if latest else None
        if latest is None or latest.created_at < cutoff:
            types_needed.append(consent_type.value)

    return {
        "required": bool(types_needed),
        "interval_days": interval,
        "types_needed": types_needed,
        "dpdp_granted_at": granted_at[ConsentType.DPDP],
        "sim_granted_at": granted_at[ConsentType.SIM_TRACKING],
    }


def submit_consents(
    db: Session, employee_id: str, dpdp: bool, sim_tracking: bool
) -> list[Consent]:
    records = [
        Consent(
            employee_id=employee_id,
            consent_type=ConsentType.DPDP,
            granted=dpdp,
        ),
        Consent(
            employee_id=employee_id,
            consent_type=ConsentType.SIM_TRACKING,
            granted=sim_tracking,
        ),
    ]
    db.add_all(records)
    db.commit()
    for record in records:
        db.refresh(record)
    return records
