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

## Nav-arrow rotation = route travel bearing, NOT device compass
The nav marker rotates by the route travel-direction bearing (`headingDeg`) —
the SAME bearing the camera uses — so on the `flat` marker the chevron always
points forward/up along the route.

**Why:** It previously used the raw device compass (`watchHeadingAsync`). The
camera rotates the map by the travel bearing (travel-up), but the compass
reports where the phone's top edge physically points. When the phone is mounted
or held opposite to travel, the two disagree ~180° and the flat arrow renders
reversed (reported from a real ride).

**How to apply:** Keep the marker rotation and the camera heading on the SAME
basis. Do not reintroduce device-compass rotation for a `flat` navigation
marker unless the camera is also switched to compass heading. The compass watch
was removed from `useTripTracking` (nothing consumed it).

## react-native-maps AnimatedRegion.timing type quirk
`AnimatedRegion.timing({ latitude, longitude, ..., duration })` is correct at
runtime but its TS types wrongly also demand Animated's `toValue`. Cast the
config `as never` to satisfy the compiler. Smooth marker glide uses
`AnimatedRegion` + `MarkerAnimated`: `setValue` to seed the first fix, `.timing`
(~900 ms) thereafter.
