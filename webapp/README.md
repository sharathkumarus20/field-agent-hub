# Web Admin (`@workspace/webapp`)

React + Vite single-page admin app for the Customer Service Field Agent platform.
Bank/operations admins sign in to register field employees, manage branches,
monitor live field movement, inspect trip routes (with untracked segments) and
playback, and configure the consent re-prompt interval.

It consumes the FastAPI backend (the `api-server` artifact) under `/api`.

## Architecture

- **Stack:** React 18, TypeScript, Vite, Tailwind v4, wouter (routing),
  TanStack Query (data fetching/cache), Radix UI primitives.
- **Isolation:** all web code lives in `webapp/` only. No backend or mobile code
  here. The backend base URL is never hardcoded — it is read from env config.
- **Data layer:** a hand-written, env-driven HTTP client (`src/api/client.ts`)
  attaches the Bearer token, normalizes backend error shapes, and on `401`
  clears auth and emits an unauthorized event. API modules live in `src/api/*`,
  query hooks in `src/hooks/queries.ts`, auth/session in `src/store/auth.tsx`.
- **Map abstraction:** `src/lib/map/*` exposes a pluggable map provider with a
  clean SVG placeholder (`PlaceholderMap`) that renders the route and visibly
  marks untracked segments. When `VITE_GOOGLE_MAPS_API_KEY` is provided, a real
  Google Maps provider can be dropped in behind the same interface with no
  changes to the pages.
- **Routing:** an outer `Switch` serves `/login` and `/signup`; every other path
  falls through to a default route guarded by `ProtectedRoute` and wrapped in the
  `AppShell`, which contains the inner page `Switch`. A top-level `ErrorBoundary`
  prevents any single page error from blanking the whole app.

## Configuration (env)

Vite inlines `VITE_*` variables at build time. All variables are declared in the
single `.env` file. Values from the process environment (e.g. Replit Secrets) or
Docker build args take precedence, so environments can differ without code changes.

| Variable                   | Purpose                                                        |
| -------------------------- | ------------------------------------------------------------- |
| `VITE_API_BASE_URL`        | Backend base URL. `/api` when behind the shared/reverse proxy. |
| `VITE_APP_NAME`            | Display name shown in the UI.                                  |
| `VITE_GOOGLE_MAPS_API_KEY` | Optional. Enables a real map provider; placeholder until set.  |

Never commit real secrets. `.env.local` / `.env.*.local` are git-ignored for
machine-specific overrides.

## Develop (Replit)

The app runs as the `web-admin` artifact via a Replit workflow, which provides
`PORT` and `BASE_PATH`. Use the workspace preview pane, or restart the workflow —
do **not** run `pnpm dev` at the repo root.

```bash
pnpm --filter @workspace/webapp run typecheck   # type-check
pnpm --filter @workspace/webapp run build        # production build -> dist/public
```

`vite.config.ts` requires `PORT` and `BASE_PATH` to be set (the workflow and the
Dockerfile both provide them).

## Production build (Docker)

The app is a pnpm workspace package, so the Docker **build context is the
monorepo root** (it needs `pnpm-workspace.yaml` and `pnpm-lock.yaml`):

```bash
docker build -f webapp/Dockerfile -t web-admin .
docker run -p 8080:80 web-admin
```

The image builds the static SPA and serves it with nginx (`nginx.conf`) using an
SPA fallback. The container serves **only** the frontend; routing `/api` to the
backend is the job of the top-level reverse proxy in `deploy/`.

Override build-time config with `--build-arg` (e.g.
`--build-arg VITE_API_BASE_URL=https://api.example.com/api`).
