---
name: Mobile live-navigation guidance
description: Non-obvious decisions for the Expo trip navigation map (rerouting, heading, animated marker)
---

# Mobile live-navigation guidance (Expo trip map)

## Off-route rerouting via a stable anchor (avoid oscillation)
The ACTIVE guidance route is NOT recomputed from every position update. It is
anchored at a `rerouteOrigin` state that only changes when (a) the trip becomes
ACTIVE (seeded from the freshest known position) or (b) the agent drifts more
than a threshold (~60 m) from the drawn polyline.

**Why:** Earlier the origin was the live position rounded to a coarse grid
(~110 m). Measuring off-route distance against a route that *starts* up to ~78 m
away from the true position oscillates (off→reroute→on→coarse→off…). Anchoring
the route at the exact position captured at reroute time means the fresh route
starts at ~0 m deviation, so it stabilises immediately.

**How to apply:** Any "recalculate on deviation" logic must compute the new
route from the *exact* current position, not a rounded/gridded one, or the
deviation check will fight the rounding. Keep the deviation threshold well above
GPS jitter.

## Freshest position source differs on device vs web
Off-route detection and the route anchor read `tracking.position ?? last
recorded GPS point`. On a real device the background location service posts pings
out-of-process, so `useTripTracking.position` is usually null — the last recorded
route point is the real "current position". Never rely on the foreground live fix
alone for device navigation logic.

## Device heading, not computed bearing
Marker rotation prefers the live compass heading from
`Location.watchHeadingAsync` (captured in `useTripTracking`, ACTIVE + native
only), falling back to the route travel-direction bearing. Heading watch emits
negative values when uncalibrated — skip those.

## react-native-maps AnimatedRegion.timing type quirk
`AnimatedRegion.timing({ latitude, longitude, ..., duration })` is correct at
runtime but its TS types wrongly also demand Animated's `toValue`. Cast the
config `as never` to satisfy the compiler. Smooth marker glide uses
`AnimatedRegion` + `MarkerAnimated`: `setValue` to seed the first fix, `.timing`
(~900 ms) thereafter.
