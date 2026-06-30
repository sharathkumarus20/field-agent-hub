#!/bin/bash
set -e

# Reconcile JS/TS workspace dependencies after a task merge.
# Use a non-frozen install so a lockfile left inconsistent by a merge is
# repaired instead of hard-failing (CI-style --frozen-lockfile breaks on merge
# drift).
pnpm install

# NOTE: The database is owned by the Python backend (backend/) and managed with
# Alembic migrations (`cd backend && alembic upgrade head`), NOT drizzle. Do not
# run `drizzle-kit push` here: the scaffold's @workspace/db drizzle schema does
# not reflect the backend schema, so a push would attempt to DROP the backend's
# real tables. Backend schema changes are applied via Alembic by the backend
# workflow / deployment, not by post-merge setup.
