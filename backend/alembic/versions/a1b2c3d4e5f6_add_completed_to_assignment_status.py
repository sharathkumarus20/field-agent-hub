"""add COMPLETED to assignment_status enum

Revision ID: a1b2c3d4e5f6
Revises: 472ac8c1fa21
Create Date: 2026-07-02

"""
from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, None] = '472ac8c1fa21'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add the new value to the existing Postgres enum type. IF NOT EXISTS makes
    # this idempotent if the value was already added out-of-band.
    op.execute("ALTER TYPE assignment_status ADD VALUE IF NOT EXISTS 'COMPLETED'")


def downgrade() -> None:
    # Postgres cannot drop a value from an enum type; downgrade is a no-op.
    pass
