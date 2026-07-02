---
name: Field Agent Expo mobile app
description: Non-obvious constraints when developing/testing the mobileapp Expo app on Replit
---

# Field Agent mobile app (`mobileapp/` → artifact `mobile`)

## Testing on the web preview
- The Expo app renders on web via Metro, so `runTest` (Playwright) can drive it.
- `expo-location` HAS a web build backed by the browser Geolocation API, so
  foreground reads/watches work in the web preview (permission prompt applies).
  Only the background/foreground-service tracking is native-only. RN-web
  `Alert.alert` is a silent no-op — errors alerted that way are invisible on
  web; route alerts through a web-aware helper instead.
- Phone+OTP login IS testable on web because in dev mode the backend returns the
  OTP and the verify screen displays it as "Development code: NNNNNN". A test
  agent reads that code off-screen and enters it.
- Use a provisioned test employee (query the dev DB for one). A freshly seeded
  employee may already be consented (status `required:false`); to exercise the
  consent screens, reset that employee's consent rows in the DB first.

## Backend route contract (consumed by RouteMap / trip detail)
- `GET /api/trips/{id}/route` segment `type` is lowercase `"tracked"`/`"untracked"`.
  Detect untracked via `/untrack|gap/i`. `segments.length === points.length - 1`.

## Background location task runs in its own JS context
- Trip tracking uses an Android foreground-service location task
  (`Location.startLocationUpdatesAsync` + `TaskManager.defineTask`). When the app
  is killed the task fires in a fresh headless JS context, so it CANNOT rely on
  any in-memory React/store state: persist the active trip id (AsyncStorage) and
  rehydrate the auth token from secure storage (`loadToken`) inside the task
  before POSTing pings. Define the task at module load and import that module in
  `app/_layout.tsx` so headless invocations can resolve it.
- `defineTask` and `startLocationUpdatesAsync` are guarded by `Platform.OS !==
  "web"` — web preview can't run them; the web fallback is a plain foreground
  geolocation watch that only tracks while the screen stays open.
- **Expo Go cannot run the background-location foreground service** (that needs a
  development build). `startLocationUpdatesAsync` throws there. So the native
  path must be try/catch: attempt the durable background service first, and on
  ANY failure degrade to the same foreground `watchPositionAsync` used on web —
  otherwise users testing in Expo Go get "Couldn't start location tracking" and
  zero GPS points. Foreground tracking pauses when the screen locks, so surface
  the mode to the UI (background-capable vs foreground-only) instead of always
  claiming it "keeps running in the background". Tracking uses device GPS only —
  it needs NO Google Maps API key (keys are only for the map *display*).

## Map is native `react-native-maps`, web is placeholder
- The device map is `react-native-maps` (`PROVIDER_GOOGLE`), NOT a WebView. It
  renders a real interactive map in Expo Go with **no** API key (Google's bundled
  key covers Expo Go); the `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` only matters for
  standalone/dev builds and is injected as `android.config.googleMaps.apiKey` via
  `app.config.ts` (dynamic config layered over `app.json`), added only when the
  env var is set — never hardcoded.
- `react-native-maps` has NO web build, so it must be kept out of the web bundle:
  provide a `GoogleRouteMap.web.tsx` stub (same props, returns null) alongside the
  native `GoogleRouteMap.tsx`. Metro resolves the `.web.tsx` on web so the native
  module is never imported there. `RouteMap` branches on `Platform.OS !== "web"`:
  native → `GoogleRouteMap`, web → SVG placeholder. Don't expect the real map in
  the Replit web preview — verify map changes via typecheck + on-device.
- **Camera-follow must key off ACTIVE state + current position, NOT a foreground
  live fix.** On native the durable background service is what runs while a trip
  is active, and it posts pings out-of-process — `useTripTracking.position` (set
  only by the foreground `watchPositionAsync` callback) stays null on device. So
  the "moving dot + follow" live position comes from the ~5s route poll's latest
  point. Gate follow on `active === true && currentCoord != null`, where
  `currentCoord` falls back live-fix → playbackIndex → last route point. Gating
  follow on `livePosition != null` silently disables it on real devices.

## Offline-resilient GPS pings (no-signal areas)
- Each ping carries a device-minted `client_id`; the backend de-dupes on
  `(trip_id, client_id)` (unique constraint + pre-insert filter) so a batch
  re-sent after a lost ack is never double-counted. `PingAccepted.accepted`
  reflects only NEWLY stored points. `client_id`-less (legacy) pings always insert.
- The on-device ping queue (`src/lib/ping-queue.ts`) is persisted in AsyncStorage
  keyed by trip. The **background location task** (`src/lib/background-location.ts`)
  owns sending: it appends each batch to the queue, then flushes the whole queue;
  a failed send leaves points buffered for the next batch / app launch, so an
  active trip survives restart without losing collected points. `useTripTracking`
  no longer sends pings itself — it only manages the background service lifecycle.
- Because the foreground-service task runs whenever the trip is ACTIVE (even with
  the app open), it is the single ping path — don't reintroduce a foreground
  flush in the hook or points get double-sent.

## Consent gating must be fail-closed
- The root navigator only enters `(tabs)` after a **successful** consent-status
  fetch confirms `required === false`. On a pending/errored status fetch, do NOT
  fall through to the app — show a loading/error state. A `?? false` default on
  `required` is fail-open and was a bug.

**Why:** these cost repeated trial-and-error to discover and are not visible from
the code alone (they depend on the running backend's behavior + the web-preview
sandbox limits + a consent-gating correctness requirement).

**How to apply:** when verifying mobile changes, use `runTest` for auth/dashboard/
trip-viewing/playback, and `curl` the trip lifecycle for GPS-dependent paths.
Restart the Expo dev server only via `restart_workflow` (workflow
`artifacts/mobile: expo`), never `npx expo`.

## Unit testing the consent gate
- `mobileapp` uses **vitest** (node env, `vitest.config.ts`, `pnpm --filter
  @workspace/mobileapp run test`, registered as the `test` validation) ONLY for
  dependency-free logic — it does not render Expo/RN screens. The compliance-
  critical fail-closed gate lives in pure functions so it can be exhaustively
  tested this way; the fetch-failure path can't be exercised against a healthy
  dev backend, so prefer deterministic unit coverage over a live e2e for it.
- **Why:** native RN/expo-router under vitest is a rabbit hole; extracting the
  decision into pure selectors keeps the gate testable without that overhead.
