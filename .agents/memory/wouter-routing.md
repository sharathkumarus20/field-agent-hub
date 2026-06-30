---
name: wouter wildcard routing blank screen
description: Why multi-segment deep links rendered blank in the webapp and the routing pattern that fixes it
---

# wouter wildcard catch-all silently renders nothing for multi-segment paths

In the React webapp (wouter v3), an outer `<Switch>` used a single catch-all
`<Route path="/:rest*">` to wrap the protected `AppShell` + inner page `Switch`.
That wildcard matched single-segment paths (`/employees`, `/dashboard`) but did
**not** match multi-segment deep links (`/employees/:id`, `/trips/:id`). Because
the outer `Switch` had no fallback, those routes matched nothing and rendered a
completely blank page — **no console error, no error-boundary trigger, no Vite
overlay** (it is not a throw; `Switch` just renders nothing on no match).

**Why this was hard to diagnose:** the symptom looks like a render crash (blank
white screen) but produces zero diagnostics. The tell was the screenshot showing
only the body background with no `AppShell` sidebar — meaning the outer route
never matched, not that a child threw.

**Fix / pattern:** outer `Switch` lists public routes (`/login`, `/signup`) then
a **default `<Route>` with no `path`** (matches everything else) that wraps
`ProtectedRoute` + `AppShell` + the inner `Switch` of pages. The inner `Switch`
matches the full path and ends with a no-path `<Route component={NotFound}>`.

**How to apply:** never rely on a single `:param*` wildcard as a catch-all for
nested routing in wouter. Use a no-path default `<Route>`. Also keep a top-level
`ErrorBoundary` so genuine render errors degrade gracefully instead of blanking.
