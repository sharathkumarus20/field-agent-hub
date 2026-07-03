// Display-only foreground navigation location watch.
//
// This is SEPARATE from `useTripTracking`, which owns the durable trip pings.
// On a full native build tracking runs in a background TaskManager service that
// posts pings out-of-process, so the foreground live fix is usually null and the
// map would only have coarse ~5s server route points to move by. To make the
// ACTIVE-trip map feel like Google Maps (a smoothly gliding vehicle, a camera
// that follows the real travel direction), this hook runs a high-frequency
// foreground watch while the trip screen is open and ACTIVE and returns a
// filtered, smoothed position + fused heading for the UI ONLY. It never sends
// pings, so it can't duplicate or disturb the tracking pipeline.
//
// Native-only: the web preview always renders the SVG placeholder (no real map),
// so running a second browser geolocation watch there would be wasted work — web
// keeps using `useTripTracking.position` unchanged.

import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

import {
  bearingBetween,
  headingDeltaDeg,
  metersBetween,
  smoothHeadingDeg,
  type LatLng,
} from "@/src/lib/location";

export interface NavLocationState {
  /** Filtered live position for the moving marker / camera (null until a fix). */
  position: LatLng | null;
  /** Fused, smoothed travel heading in degrees (0–360), or null when unknown. */
  heading: number | null;
  /** Ground speed in m/s from the last accepted fix, or null. */
  speed: number | null;
  /** Horizontal accuracy of the last accepted fix in metres, or null. */
  accuracy: number | null;
}

const EMPTY: NavLocationState = {
  position: null,
  heading: null,
  speed: null,
  accuracy: null,
};

// Drop fixes worse than this once we already have one — keeps a wild low-accuracy
// reading from teleporting the marker. The very first fix is always accepted so
// navigation can start even while the GPS is still settling.
const MAX_ACCURACY_M = 45;
// Reject physically impossible jumps between consecutive fixes (GPS drift /
// multipath): ~60 m/s ≈ 216 km/h, far above any field-agent transport.
const MAX_JUMP_SPEED = 60;
// Above this ground speed the GPS course-over-ground is trustworthy as the
// travel direction; below it we fall back to movement/compass so a stationary
// agent doesn't get a random heading.
const MOVING_SPEED = 1.2;
// Surface a new UI state only on meaningful change — avoids re-rendering (and
// re-animating) the map for sub-metre GPS jitter.
const MIN_MOVE_M = 2.5;
const MIN_HEADING_DELTA = 4;
// Heading smoothing weight (new reading). Low enough to damp jitter, high enough
// to keep turns responsive.
const HEADING_ALPHA = 0.25;

/**
 * Foreground navigation watch. Pass `active` (the trip is ACTIVE and this screen
 * is mounted); returns a filtered/smoothed position + fused heading for the map.
 * Returns nulls on web and whenever inactive.
 */
export function useNavigationLocation(active: boolean): NavLocationState {
  const [state, setState] = useState<NavLocationState>(EMPTY);

  // Last ACCEPTED raw fix — drives jump detection + movement-derived bearing.
  const lastRef = useRef<{ pos: LatLng; t: number } | null>(null);
  // Last state actually surfaced to the UI — drives the throttle thresholds.
  const emittedRef = useRef<{ pos: LatLng; heading: number | null } | null>(null);
  // Rolling smoothed heading.
  const headingRef = useRef<number | null>(null);
  // Latest magnetometer compass heading (fallback when GPS course is unusable).
  const compassRef = useRef<number | null>(null);

  useEffect(() => {
    if (!active || Platform.OS === "web") {
      lastRef.current = null;
      emittedRef.current = null;
      headingRef.current = null;
      compassRef.current = null;
      setState(EMPTY);
      return;
    }

    let cancelled = false;
    let posSub: Location.LocationSubscription | null = null;
    let headSub: Location.LocationSubscription | null = null;

    async function start(): Promise<void> {
      // `useTripTracking` requests foreground permission when a trip goes active,
      // which can resolve slightly AFTER this watch mounts. We never prompt here
      // (that would double-prompt); instead we poll the status a few times so the
      // watch arms itself once tracking's prompt is granted, rather than staying
      // idle for the whole session. Best-effort: give up quietly if still denied.
      let granted = false;
      for (let i = 0; i < 5 && !cancelled; i += 1) {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status === "granted") {
          granted = true;
          break;
        }
        // Stop early on a hard denial that can't flip to granted without a prompt.
        if (perm.status === "denied" && !perm.canAskAgain) break;
        await new Promise((r) => setTimeout(r, 1500));
      }
      if (cancelled || !granted) return;

      // Compass heading — a fallback used only when GPS course-over-ground is
      // unavailable (stationary / weak fix). Optional: some devices/emulators
      // have no magnetometer, so failures are swallowed.
      try {
        headSub = await Location.watchHeadingAsync((h) => {
          const deg = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
          if (deg >= 0) compassRef.current = deg;
        });
      } catch {
        /* no compass — GPS course / movement bearing still drive heading */
      }
      if (cancelled) {
        headSub?.remove();
        headSub = null;
        return;
      }

      posSub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 1000,
          distanceInterval: 2,
        },
        (loc) => {
          const { latitude, longitude, accuracy, speed, heading } = loc.coords;
          const now = loc.timestamp || Date.now();
          const next: LatLng = { lat: latitude, lng: longitude };
          const acc = accuracy ?? null;
          const last = lastRef.current;

          // Noise filter: once we have a fix, drop very inaccurate ones.
          if (last && acc != null && acc > MAX_ACCURACY_M) return;
          // Noise filter: drop implausible teleports.
          if (last) {
            const d = metersBetween(last.pos, next);
            const dt = Math.max(0.001, (now - last.t) / 1000);
            if (d / dt > MAX_JUMP_SPEED) return;
          }

          // Heading fusion: prefer GPS course when moving; else derive from the
          // movement vector; else the compass. Never the route polyline — the
          // marker must reflect where the agent is actually pointing/going.
          const spd = speed != null && speed >= 0 ? speed : null;
          let raw: number | null = null;
          if (heading != null && heading >= 0 && (spd == null || spd >= MOVING_SPEED)) {
            raw = heading;
          } else if (last && metersBetween(last.pos, next) >= MIN_MOVE_M) {
            raw = bearingBetween(last.pos, next);
          } else if (compassRef.current != null) {
            raw = compassRef.current;
          }
          if (raw != null) {
            headingRef.current =
              headingRef.current == null
                ? raw
                : smoothHeadingDeg(headingRef.current, raw, HEADING_ALPHA);
          }
          const smoothed = headingRef.current;

          lastRef.current = { pos: next, t: now };

          // Throttle: emit only on meaningful movement or heading change so the
          // marker/camera aren't churned by jitter.
          const emitted = emittedRef.current;
          const movedEnough =
            !emitted || metersBetween(emitted.pos, next) >= MIN_MOVE_M;
          const turnedEnough =
            !emitted ||
            (smoothed != null &&
              emitted.heading != null &&
              headingDeltaDeg(emitted.heading, smoothed) >= MIN_HEADING_DELTA) ||
            (smoothed != null && emitted.heading == null);
          if (!movedEnough && !turnedEnough) return;

          emittedRef.current = { pos: next, heading: smoothed };
          setState({ position: next, heading: smoothed, speed: spd, accuracy: acc });
        },
      );
      if (cancelled) {
        posSub?.remove();
        posSub = null;
      }
    }

    void start();

    return () => {
      cancelled = true;
      posSub?.remove();
      headSub?.remove();
      posSub = null;
      headSub = null;
    };
  }, [active]);

  return state;
}
