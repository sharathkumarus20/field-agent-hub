# Customer Service Field Agent App

_A platform with an Android mobile app and a web app for customer service field agents. Detailed flow, folder, and file structure to be provided._

## Run & Operate

_Three independent projects, each with its own tooling and env config. Populate exact run commands as each project is implemented._

- `backend/` — FastAPI + Postgres (Python). Runs as the `api-server` artifact (uvicorn) under the shared proxy at `/api`. Locally: `cd backend && python -m uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080}`. Migrations: `cd backend && alembic upgrade head` (generate: `alembic revision --autogenerate -m "msg"`). Requires `DATABASE_URL`; JWT signing reads `JWT_SECRET` (falls back to `SESSION_SECRET`). API docs at `/api/docs`, health at `/api/healthz`.
- `webapp/` — React/Vite web frontend. Build/dev commands live here.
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

_Describe the high-level user-facing capabilities of this app once they exist._

## User preferences

- Keep the three projects (`backend/`, `webapp/`, `mobileapp/`) completely isolated and organized — no mixing of code, imports, dependencies, or configs across them.
- Never hardcode backend API URLs, base URLs, or endpoints in the web or mobile apps — read them from each app's own environment config.
- Never hardcode secrets, API keys, tokens, or DB credentials anywhere — use environment variables.
- Each project should have its own env configuration (e.g. `.env.development`, `.env.staging`, `.env.production`) to switch between Dev/Test/Staging/Prod without code changes.
- Favor clean, scalable, production-ready architecture with clear separation of concerns over shortcuts.

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
