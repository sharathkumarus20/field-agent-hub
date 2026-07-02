# Customer Service Field Agent App

_A platform with an Android mobile app and a web app for customer service field agents. Detailed flow, folder, and file structure to be provided._

## Run & Operate

_Three independent projects, each with its own tooling and env config. Populate exact run commands as each project is implemented._

- `backend/` — FastAPI + Postgres (Python). Runs as the `api-server` artifact (uvicorn) under the shared proxy at `/api`. Locally: `cd backend && python -m uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080}`. Migrations: `cd backend && alembic upgrade head` (generate: `alembic revision --autogenerate -m "msg"`). Requires `DATABASE_URL`; JWT signing reads `JWT_SECRET` (falls back to `SESSION_SECRET`). API docs at `/api/docs`, health at `/api/healthz`.
- `webapp/` — React/Vite web admin (`@workspace/webapp`). Runs as the `web-admin` artifact under the shared proxy at `/`. Reads `VITE_API_BASE_URL` (default `/api`) from its env files — never hardcoded. Type-check: `pnpm --filter @workspace/webapp run typecheck`. Build: `pnpm --filter @workspace/webapp run build` (outputs `dist/public`; requires `PORT` + `BASE_PATH`, which the workflow/Dockerfile provide). Do NOT run `pnpm dev` at the repo root. Docker build context is the monorepo root: `docker build -f webapp/Dockerfile -t web-admin .`.
- `mobileapp/` — Expo React Native app (`@workspace/mobileapp`). Runs as the `mobile` artifact; `artifacts/mobile` is a thin host shim whose workflow delegates to this package (mirrors `web-admin` → `webapp`). Dev: `pnpm --filter @workspace/mobileapp run dev` (Expo dev server). Type-check: `pnpm --filter @workspace/mobileapp run typecheck`. API base URL is env-driven via `src/lib/env.ts` (never hardcoded); reads `EXPO_PUBLIC_*` only, declared in a single `.env` file. Expo/EAS commands live here.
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

- **Web Admin** (`webapp/`, live): admins log in (self-signup is disabled on the backend — admins are provisioned), register field employees (name/phone/branch), manage branches, and monitor field movement. Includes an overview dashboard (active trips, employee/branch counts, live movement feed), an employee list with detail pages, per-trip route maps that visibly mark untracked segments with trip playback, and a configuration page for the consent re-prompt interval. The map is behind a pluggable abstraction: when `VITE_GOOGLE_MAPS_API_KEY` is set it renders live Google Maps, otherwise a self-contained SVG placeholder (the Google provider also falls back to the placeholder if the script fails to load).
- **Mobile** (`mobileapp/`, live): field-agent Expo app (Android target). Agents sign in with their provisioned work phone via OTP (unknown phones rejected; dev OTP shown on the verify screen), accept DPDP + SIM-tracking consent (re-prompted on the admin-configured interval), then view a personal dashboard, manage their profile, and run trips: pick transport, search the destination with live Google Places autocomplete (selecting a suggestion pins its coordinates and shows the driving distance/ETA from the agent's current location), create/start/end a trip, stream GPS pings (`expo-location`) that keep collecting in the background / while the screen is locked via an Android foreground-service location task (persistent notification), and review completed trips on a route map with untracked segments marked and step-through playback. Map is behind a pluggable abstraction: with `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` set it renders live Google Maps on native (web preview always shows the SVG placeholder); otherwise the SVG placeholder is used everywhere.

## User preferences

- Keep the three projects (`backend/`, `webapp/`, `mobileapp/`) completely isolated and organized — no mixing of code, imports, dependencies, or configs across them.
- Never hardcode backend API URLs, base URLs, or endpoints in the web or mobile apps — read them from each app's own environment config.
- Never hardcode secrets, API keys, tokens, or DB credentials anywhere — use environment variables.
- Each project declares ALL its environment variables in a single committed `.env` file (`backend/.env`, `webapp/.env`, `mobileapp/.env`) — no per-environment `.env.development`/`.env.staging`/`.env.production` split. Real secrets stay in the process environment (Replit Secrets / Docker env), which always takes precedence over the file.
- Favor clean, scalable, production-ready architecture with clear separation of concerns over shortcuts.

## Gotchas

- Admin account model: public `POST /api/auth/admin/signup` is **open self-signup** (per user request) — anyone can create an admin account and is logged in on success, so they can sign in afterward with the same credentials (409 on duplicate email). Authenticated admins can additionally provision others via `POST /api/auth/admins` (guarded by `get_current_admin`; 409 on duplicate email), surfaced in the web app at `/admins/new` ("Admins" nav item). Both the signup and create-admin pages have a confirm-password field with client-side match/length validation; the backend requires `password` min length 8. Note: open self-signup means anyone reaching `/signup` can create an admin — this was an explicit product decision over the more restrictive bootstrap-only model.
- webapp routing (wouter): a single wildcard route like `path="/:rest*"` only matches single-segment paths, so multi-segment deep links (`/employees/:id`, `/trips/:id`) silently render nothing (no error, blank screen). Use an outer `Switch` with a default `<Route>` (no `path`) wrapping the shell + inner `Switch`, not a wildcard. A top-level `ErrorBoundary` guards against blank-screen render errors.
- `webapp` build/typecheck need `PORT` and `BASE_PATH` env (vite.config throws otherwise). The workflow and Dockerfile provide them; from bash, prefer `typecheck` over `build`.
- `mobileapp` (Expo): trip start/end coordinates are **optional** end-to-end — backend `POST /trips/{id}/start|end` accept `lat`/`lng: null` (`TripLocationOptional`), and the app sends `{lat: null, lng: null}` when no fix is available, so starting a trip never fails just because location is missing. On web, `expo-location` falls back to the browser Geolocation API: shared helper `src/lib/location.ts` (`getCurrentLocation` / `getCurrentLocationOrNull`, 8s web timeout) is the only way screens read position, and `useTripTracking` has a web foreground fallback (`watchPositionAsync` → direct ping POSTs while the screen is open; the durable background queue remains native-only). RN-web `Alert.alert` is a **silent no-op** — always use `src/lib/alert.ts` (`showAlert`/`showConfirm`: window.alert/confirm on web, native Alert otherwise), never `Alert.alert` directly. The trip details screen shows a schematic planned route (current position → destination pin, dashed line) for CREATED trips via `RouteMap`'s `destination`/`origin` props (both map providers support them). Background tracking uses a TaskManager task (`fieldagent-background-location`) started via `Location.startLocationUpdatesAsync` with an Android `foregroundService`; the task runs in its own JS context when the app is killed, so it reads the active trip id from AsyncStorage and rehydrates the auth token from secure storage (`loadToken`) before POSTing pings. The task is registered by importing `src/lib/background-location.ts` in `app/_layout.tsx` so headless invocations resolve it. Restart the Expo dev server only via the `restart_workflow` tool (workflow `artifacts/mobile: expo`), never `npx expo`. Backend route segment `type` is lowercase `"tracked"`/`"untracked"`; detect untracked via `/untrack|gap/i`. The map uses an SVG placeholder until `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` is set.

- Google Maps keys (all in Replit **Secrets**, never committed — `setEnvVars(shared)` would write them into the tracked `.replit`, so use Secrets): frontend publishable key `VITE_GOOGLE_MAPS_API_KEY` (webapp) + `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` (mobile, same value) drive the live map displays; a separate confidential `GOOGLE_MAPS_API_KEY` powers ALL backend server-side Google calls (geocoding, Places autocomplete/details, Distance Matrix) and is never exposed to clients. Geocoding (`backend/app/modules/trips/geocoding.py`, stdlib `urllib`, 5s timeout, never raises) runs in `create_trip` to fill `destination_lat`/`lng` from `destination_text` **only when the client omits coordinates**; any failure (unset key, network, no results) leaves coords null and the trip is still created — existing flow unchanged.
- Destination search (mobile trip-create flow): the confidential key requires **Places API + Distance Matrix API** enabled (in addition to Geocoding). Backend proxies live in `backend/app/modules/trips/places.py` (`PlacesClient`, stdlib `urllib`, 5s timeout, all best-effort → `[]`/`None` on any failure) and are exposed as auth-guarded `GET /api/places/autocomplete`, `/api/places/details`, `/api/places/distance`, `/api/places/reverse-geocode` (see `trips/router.py`). Autocomplete takes optional `origin_lat`/`origin_lng` that *bias* (never restrict — `location`+`radius=50000`, no `strictbounds`, no `types` filter) results toward the agent's position, Google-Maps-style. `/places/distance` takes `mode` (`driving|walking|bicycling|transit`, validated; unknown → driving; transit adds `departure_time=now`) and echoes `mode` in the response. Mobile (`mobileapp/app/trip/new.tsx`) calls them via the env-driven base URL (`src/api/places.api.ts` + `usePlaceAutocomplete`): on mount it best-effort fetches the current position (shown as a "Your location" card, reverse-geocoded via the backend) and passes it as the autocomplete bias (rounded to 3 decimals in the queryKey); typing debounces (300ms) → autocomplete dropdown; selecting a suggestion fetches details (pins lat/lng, passed to `create_trip` so it skips geocoding). Distance/ETA is driven by a `useEffect` keyed on `[selected, transport]` so it recomputes when the transport mode changes (`transportTravelMode()` in `src/lib/format.ts` maps WALKING→walking, BUS/METRO→transit, wheelers→driving), guarded by the monotonic `selectionRef`; `handleChangeDestination` must clear `resolving`/`distanceLoading` since abandoned requests' `finally` blocks intentionally skip state updates. Distance needs a real device — the web preview has no `expo-location`, so it shows a graceful "not available" note (autocomplete itself still works on web since it's backend-proxied). A Places session token is generated per search and rotated after each details fetch (billing best practice).

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
