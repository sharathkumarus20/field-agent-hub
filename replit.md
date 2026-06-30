# Customer Service Field Agent App

_A platform with an Android mobile app and a web app for customer service field agents. Detailed flow, folder, and file structure to be provided._

## Run & Operate

_Three independent projects, each with its own tooling and env config. Populate exact run commands as each project is implemented._

- `backend/` — FastAPI + Postgres (Python). Runs as the `api-server` artifact (uvicorn) under the shared proxy at `/api`. Locally: `cd backend && python -m uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080}`. Migrations: `cd backend && alembic upgrade head` (generate: `alembic revision --autogenerate -m "msg"`). Requires `DATABASE_URL`; JWT signing reads `JWT_SECRET` (falls back to `SESSION_SECRET`). API docs at `/api/docs`, health at `/api/healthz`.
- `webapp/` — React/Vite web admin (`@workspace/webapp`). Runs as the `web-admin` artifact under the shared proxy at `/`. Reads `VITE_API_BASE_URL` (default `/api`) from its env files — never hardcoded. Type-check: `pnpm --filter @workspace/webapp run typecheck`. Build: `pnpm --filter @workspace/webapp run build` (outputs `dist/public`; requires `PORT` + `BASE_PATH`, which the workflow/Dockerfile provide). Do NOT run `pnpm dev` at the repo root. Docker build context is the monorepo root: `docker build -f webapp/Dockerfile -t web-admin .`.
- `mobileapp/` — Expo React Native app. Expo/EAS commands live here.
- `deploy/` — docker-compose + nginx orchestration, used only at deployment.

## Stack

- Backend: FastAPI + PostgreSQL, Alembic migrations, Docker
- Web: React + Vite, served via nginx in production (Docker)
- Mobile: Expo React Native (EAS build)
- Deploy: Docker Compose + nginx reverse proxy

## Where things live

Three completely isolated, independent projects plus a deploy folder:

- `backend/` — FastAPI + Postgres. ALL backend code lives here (APIs, business logic, DB, auth, services, models, migrations, utilities).
- `webapp/` — React/Vite web frontend. ALL web frontend code lives here.
- `mobileapp/` — Expo React Native mobile app. ALL mobile code lives here.
- `deploy/` — server-side orchestration (docker-compose, nginx reverse proxy, deploy scripts), used only at deployment time.

## Architecture decisions

- Strict project isolation: never place backend files in `webapp/`/`mobileapp/`, and never place frontend/mobile files in `backend/`. Keep imports, dependencies, and configs within each project.
- Clean, scalable, production-ready architecture with clear separation of concerns. No shortcuts that mix backend, web, or mobile code.
- API config is environment-driven: backend base URLs/endpoints are NEVER hardcoded in web or mobile. Each app reads them from its own env config, enabling Dev/Test/Staging/Prod switching without source changes.

## Product

Platform for bank/operations admins to oversee customer-service field agents.

- **Web Admin** (`webapp/`, live): admins log in (self-signup is disabled on the backend — admins are provisioned), register field employees (name/phone/branch), manage branches, and monitor field movement. Includes an overview dashboard (active trips, employee/branch counts, live movement feed), an employee list with detail pages, per-trip route maps that visibly mark untracked segments with trip playback, and a configuration page for the consent re-prompt interval. The map is behind a pluggable abstraction with a placeholder until a Google Maps key is supplied.
- **Mobile** (`mobileapp/`, pending): field-agent app (trips, tracking, consent).

## User preferences

- Keep the three projects (`backend/`, `webapp/`, `mobileapp/`) completely isolated and organized — no mixing of code, imports, dependencies, or configs across them.
- Never hardcode backend API URLs, base URLs, or endpoints in the web or mobile apps — read them from each app's own environment config.
- Never hardcode secrets, API keys, tokens, or DB credentials anywhere — use environment variables.
- Each project should have its own env configuration (e.g. `.env.development`, `.env.staging`, `.env.production`) to switch between Dev/Test/Staging/Prod without code changes.
- Favor clean, scalable, production-ready architecture with clear separation of concerns over shortcuts.

## Gotchas

- Backend self-signup is disabled (`POST /api/auth/admin/signup` → 403). Admins are provisioned directly; the web signup page cannot create accounts.
- webapp routing (wouter): a single wildcard route like `path="/:rest*"` only matches single-segment paths, so multi-segment deep links (`/employees/:id`, `/trips/:id`) silently render nothing (no error, blank screen). Use an outer `Switch` with a default `<Route>` (no `path`) wrapping the shell + inner `Switch`, not a wildcard. A top-level `ErrorBoundary` guards against blank-screen render errors.
- `webapp` build/typecheck need `PORT` and `BASE_PATH` env (vite.config throws otherwise). The workflow and Dockerfile provide them; from bash, prefer `typecheck` over `build`.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
