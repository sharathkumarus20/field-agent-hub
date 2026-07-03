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

## Nav heading = FUSED DEVICE heading (primary), route bearing = fallback only
The nav marker AND the follow camera use `navHeading = liveHeading ?? headingDeg`
where `liveHeading` is a fused DEVICE travel heading and `headingDeg` (route
travel-direction bearing) is only the fallback before the first device fix. The
marker rotation and camera heading are ALWAYS the same value, so on the `flat`
marker the vehicle stays upright/forward while following (they cancel).

**Why:** A display-only foreground watch (`useNavigationLocation`, native-only)
now fuses GPS course-over-ground (when speed ≥ ~1.2 m/s) → movement bearing →
magnetometer compass, exponentially smoothed (alpha≈0.25). This makes the arrow
reflect where the agent is actually pointing/going even off-route, which the
pure route-bearing approach could not. The invariant that broke a real ride was
using the RAW compass for marker rotation while the camera used travel bearing —
they disagreed ~180° when the phone was mounted opposite to travel and the arrow
reversed. Fusing + keeping marker and camera on ONE basis fixes both.

**How to apply:** Keep marker rotation and camera heading on the SAME value.
Never rotate a `flat` marker by raw compass while the camera uses a different
basis. Route bearing is a legitimate FALLBACK (stationary at start), not the
primary source.

## Display-only nav watch must never touch the ping pipeline
`useNavigationLocation` exists purely to drive the map (smooth marker + camera).
It runs a high-frequency foreground `watchPositionAsync(BestForNavigation)` +
compass, filters noise (reject accuracy > ~45 m once seeded, reject jumps
> ~60 m/s), and throttles emits (~2.5 m / ~4°). It sends NO pings.

**Why:** The durable trip pings are owned solely by `useTripTracking` (a
background TaskManager service posting out-of-process). Mixing a second location
consumer into that pipeline risks duplicate/rogue pings. On device the
foreground fix is usually null, so nav position feeds display only; the reroute
anchor still prefers it (`nav.position ?? tracking.position`) but off-route math
reads the RAW position, never the snapped display coordinate.

**How to apply:** Keep any future nav-feel improvements in a display-only hook.
It reads permission (polls `getForegroundPermissionsAsync` a few times so it arms
after `useTripTracking` prompts — never prompts itself) and must never call ping
/ background-task APIs.

## Snap-to-road is presentation-only (must not suppress reroute)
`GoogleRouteMap` snaps the displayed marker/camera coordinate onto the guidance
polyline when within ~20 m (`nearestOnPolyline`, returns null beyond that) to
hide GPS jitter. The off-route reroute check in `trip/[id].tsx` uses the RAW
position, not the snapped one, so a genuine deviation still triggers a reroute.

**How to apply:** Never feed a snapped/display coordinate into deviation or
distance-covered logic — snapping would mask real drift.

## react-native-maps AnimatedRegion.timing type quirk
`AnimatedRegion.timing({ latitude, longitude, ..., duration })` is correct at
runtime but its TS types wrongly also demand Animated's `toValue`. Cast the
config `as never` to satisfy the compiler. Smooth marker glide uses
`AnimatedRegion` + `MarkerAnimated`: `setValue` to seed the first fix, `.timing`
(~900 ms) thereafter.
