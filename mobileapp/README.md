# Field Agent — Mobile App (`@workspace/mobileapp`)

Expo (React Native) app for customer-service **field agents** (Android target).
Field agents sign in with their work phone number, accept consent, and record
field trips with foreground GPS tracking. It consumes the FastAPI backend at
`/api`.

This project is **fully isolated** from `backend/` and `webapp/`: no shared code,
imports, dependencies, or configs. It talks to the backend only over HTTP using
an environment-driven API client.

## How it runs in the workspace

`artifacts/mobile` is a thin host shim whose workflow delegates to this package
(mirroring `web-admin` → `webapp`). The dev workflow runs:

```bash
pnpm --filter @workspace/mobileapp run dev
```

which starts the Expo dev server. Open it via Expo Go (Android) using the QR /
dev URL, or the web preview. Do **not** run `pnpm dev` at the repo root.

## Environment configuration

Only `EXPO_PUBLIC_*` variables are inlined into the bundle. The backend URL is
**never hardcoded** — it is resolved per environment in `src/lib/env.ts`:

1. `EXPO_PUBLIC_API_BASE_URL` — explicit, fully-qualified (use for staging /
   production / standalone device builds), must include the `/api` suffix.
2. `https://<EXPO_PUBLIC_DOMAIN>/api` — auto-derived from the Replit dev domain
   injected by the dev workflow (used in development).
3. `/api` — same-origin fallback (web preview behind the shared proxy).

Per-environment files:

- `.env.example` — documented template (copy as needed).
- `.env.development` — dev server on Replit (API base auto-derived).
- `.env.staging` / `.env.production` — set the fully-qualified backend base URL.

Optional `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` enables the real map provider; until a
key is supplied the app renders a self-contained SVG **placeholder map** (the map
is behind a pluggable abstraction in `src/lib/maps.ts`).

## Structure

```text
mobileapp/
├── app/                 # expo-router screens (file-based routing)
│   ├── _layout.tsx      # providers + auth/consent/app navigation gating
│   ├── (auth)/          # phone entry + OTP verification
│   ├── (consent)/       # DPDP + SIM-tracking consent (admin-gated interval)
│   ├── (tabs)/          # dashboard, trips list, profile
│   └── trip/            # new trip + trip detail (route map + playback)
├── src/
│   ├── api/             # env-driven fetch client + endpoint modules
│   ├── store/           # auth + consent React contexts (SecureStore token)
│   ├── hooks/           # React Query hooks + trip GPS tracking hook
│   ├── components/      # UI primitives, TripListItem, RouteMap
│   ├── lib/             # env, maps abstraction, formatters
│   └── types/           # API response/request shapes
├── constants/colors.ts  # palette synced with the web admin
└── .env.*               # per-environment config
```

## Key flows

- **Auth**: phone → OTP. Unknown phones are rejected by the backend (`404`);
  only employees provisioned by an admin can sign in. In dev mode the OTP is
  returned by the backend and shown on the verify screen.
- **Consent**: DPDP + SIM-tracking consent, re-prompted on an admin-configured
  interval (`GET /api/consents/status`). The app is gated behind consent.
- **Trips**: pick transport, create a trip, start it (captures start location),
  stream foreground GPS pings (`expo-location`), and end it. Completed trips show
  a route map with **untracked segments** marked and step-through **playback**.

## Scripts

- `pnpm --filter @workspace/mobileapp run dev` — start Expo dev server.
- `pnpm --filter @workspace/mobileapp run typecheck` — TypeScript check.

## Notes

- Tracking is **foreground only** (Android target).
- Native location is unavailable in the web preview; starting/ending a trip from
  web shows a clear message. Use Expo Go / a device for full GPS flows.
