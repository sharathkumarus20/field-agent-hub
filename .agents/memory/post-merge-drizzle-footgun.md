---
name: Post-merge drizzle push footgun (Alembic-managed backend)
description: The scaffold post-merge script ships a destructive drizzle db push that can drop the backend's real tables
---

# Post-merge `drizzle-kit push` can drop the backend's tables

The monorepo scaffold ships `scripts/post-merge.sh` containing
`pnpm --filter db push`, which runs `drizzle-kit push` from `lib/db`
(`@workspace/db`) against `DATABASE_URL`.

In this project the database is owned by the **Python backend** (`backend/`,
FastAPI) and managed with **Alembic** migrations — `lib/db`'s drizzle schema is
the empty scaffold and does NOT reflect the backend schema. A drizzle push
therefore tries to DROP all the backend's real tables (branches,
field_employees, admins, consents, trips, tracking_pings). It only failed safe
because the interactive "delete data?" prompt got EOF (post-merge stdin is
closed).

**Why:** discovered when a task merge's post-merge setup failed — first on a
merge-broken lockfile (`pnpm install --frozen-lockfile`), and the next line
would have been the destructive drizzle push.

**How to apply:**
- Keep `scripts/post-merge.sh` to `pnpm install` only (non-frozen, so it repairs
  merge-drifted lockfiles instead of hard-failing). Do NOT run `drizzle-kit
  push` here.
- Apply backend schema changes via Alembic (`cd backend && alembic upgrade
  head`), run by the backend workflow / deployment — never via drizzle.
- `artifacts/api-server` is a thin shim whose workflow runs the Python backend;
  the drizzle `lib/db` / `artifacts/api-server` drizzle deps are scaffold
  leftovers, not the real data layer.
