// GPS tracking for an active trip.
//
// On a full native build (Android target) this drives an Android
// foreground-service-backed background location task, so points keep being
// collected while the app is backgrounded or the screen is locked. The
// background task (see `src/lib/background-location.ts`) owns sending pings to
// the backend — and durably buffers them so points collected in no-signal areas
// are retried rather than lost.
//
// Two runtimes can't run that background service and fall back to a foreground
// watch (browser/`expo-location` Geolocation) that streams positions to the
// backend while THIS screen stays open:
//   - Web (the Replit preview, used for testing).
//   - Expo Go, which does not bundle the background-location foreground service
//     (that needs a development build) — `startLocationUpdatesAsync` throws
//     there, so we degrade to foreground tracking instead of failing outright.
// In both fallbacks, locking the screen / leaving the app pauses tracking; the
// durable background queue remains a full-native-build concern.

import * as Location from "expo-location";
import { useEffect, useState } from "react";
import { Platform } from "react-native";

import { sendPings } from "@/src/api/trips.api";
import {
  isBackgroundTrackingSupported,
  startBackgroundTracking,
  stopBackgroundTrackingForTrip,
} from "@/src/lib/background-location";
import { makePingId } from "@/src/lib/ping-queue";
import type { TripStatus } from "@/src/types";

interface UseTripTrackingOptions {
  tripId: string;
  // Authoritative trip status from the server. `undefined` while loading — we
  // never start or stop tracking on an unknown status.
  status: TripStatus | undefined;
  onError?: (message: string) => void;
}

interface LatLng {
  lat: number;
  lng: number;
}

interface TripTrackingState {
  tracking: boolean;
  lastFixAt: number | null;
  // True only when the durable Android background service is running (survives
  // screen lock). False for the foreground watch fallback (web / Expo Go), which
  // only tracks while this screen is open.
  background: boolean;
  // Latest live position from the foreground watch, for an immediately-moving
  // map marker without waiting for the backend route to round-trip. Null in the
  // durable background mode (the service posts pings out-of-process), where the
  // map falls back to the latest server-side route point.
  position: LatLng | null;
  // Live device compass heading (degrees from true north, 0–360) from
  // expo-location, so the navigation marker points where the device is actually
  // facing. Null on web / when the magnetometer is unavailable, in which case
  // the map falls back to the travel-direction bearing computed from the route.
  heading: number | null;
}

export function useTripTracking({
  tripId,
  status,
  onError,
}: UseTripTrackingOptions): TripTrackingState {
  const [tracking, setTracking] = useState(false);
  const [lastFixAt, setLastFixAt] = useState<number | null>(null);
  const [background, setBackground] = useState(false);
  const [position, setPosition] = useState<LatLng | null>(null);
  const [heading, setHeading] = useState<number | null>(null);

  const active = status === "ACTIVE";
  // Only a confirmed end of THIS trip should tear down its service.
  const ended = status === "COMPLETED" || status === "CANCELLED";

  // Start/keep location tracking while the trip is active.
  useEffect(() => {
    if (!active) return;

    let cancelled = false;
    let sub: Location.LocationSubscription | null = null;

    // Foreground watch: streams positions straight to the backend while this
    // screen stays open. Used on web and as the native fallback when the
    // background service is unavailable (Expo Go). The durable queue is a
    // full-native-build concern, so failed sends just wait for the next fix.
    async function startForegroundWatch(): Promise<void> {
      sub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 5000,
          distanceInterval: 10,
        },
        (loc) => {
          setLastFixAt(Date.now());
          setPosition({
            lat: loc.coords.latitude,
            lng: loc.coords.longitude,
          });
          sendPings(tripId, [
            {
              client_id: makePingId(),
              lat: loc.coords.latitude,
              lng: loc.coords.longitude,
              accuracy: loc.coords.accuracy ?? null,
              source: "DEVICE",
              recorded_at: new Date(loc.timestamp || Date.now()).toISOString(),
            },
          ]).catch(() => {
            /* best-effort: the next fix retries */
          });
        },
      );
      if (cancelled) {
        sub.remove();
        sub = null;
        return;
      }
      setBackground(false);
      setTracking(true);
    }

    async function start() {
      // Foreground permission is required in every mode.
      const fg = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (fg.status !== "granted") {
        onError?.(
          "Location permission is required to track this trip. Enable it in Settings.",
        );
        return;
      }

      // Native full builds: prefer the durable, background-capable service so
      // tracking survives the screen locking. If it can't start in this runtime
      // (e.g. Expo Go, which needs a development build for the foreground
      // service), fall through to the foreground watch instead of failing.
      if (isBackgroundTrackingSupported()) {
        try {
          // Background permission lets tracking continue when the screen locks.
          // If only "while in use" is granted, foreground tracking still works
          // while the app is open — so warn but continue.
          const bg = await Location.requestBackgroundPermissionsAsync();
          if (cancelled) return;
          if (bg.status !== "granted") {
            onError?.(
              "Allow location \u201cAll the time\u201d so trips keep tracking when your screen is locked.",
            );
          }

          await startBackgroundTracking(tripId);
          if (!cancelled) {
            setBackground(true);
            setTracking(true);
            setLastFixAt(Date.now());
          }
          return;
        } catch {
          // Background updates aren't available here — degrade to a foreground
          // watch below rather than surfacing an error.
        }
      }

      // Foreground fallback (web, or native without background support).
      try {
        if (
          Platform.OS === "web" &&
          (typeof navigator === "undefined" || !navigator.geolocation)
        ) {
          throw new Error("no geolocation");
        }
        await startForegroundWatch();
      } catch {
        if (!cancelled) {
          onError?.(
            "Couldn't start location tracking. Keep the app open and allow location access — for tracking while the screen is locked, use the Android app build.",
          );
        }
      }
    }

    start().catch(() => {
      if (!cancelled) {
        onError?.(
          "Couldn't start location tracking. Keep the app open and allow location access.",
        );
      }
    });

    return () => {
      // Navigating away must NOT stop the native background service — tracking
      // continues in the background. For the foreground watch we do remove the
      // subscription (it can't run once the screen is gone anyway).
      cancelled = true;
      sub?.remove();
      sub = null;
      setTracking(false);
    };
  }, [active, tripId, onError]);

  // Live device compass heading while the trip is active, so the navigation
  // marker rotates to where the device is actually pointing (Google-Maps style).
  // Uses the magnetometer via expo-location — available only on a real device;
  // on web / where it's unsupported the subscription simply never starts and the
  // map falls back to the route's travel-direction bearing.
  useEffect(() => {
    if (!active) return;
    if (Platform.OS === "web") return;

    let cancelled = false;
    let sub: Location.LocationSubscription | null = null;

    (async () => {
      try {
        sub = await Location.watchHeadingAsync((h) => {
          // Prefer the true (geographic) heading; fall back to magnetic. A
          // negative value means the reading isn't available yet — skip it.
          const deg = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
          if (deg >= 0) setHeading(deg);
        });
        if (cancelled) {
          sub.remove();
          sub = null;
        }
      } catch {
        // Magnetometer unavailable in this runtime — leave heading null so the
        // map uses the computed travel bearing instead.
      }
    })();

    return () => {
      cancelled = true;
      sub?.remove();
      sub = null;
      setHeading(null);
    };
  }, [active]);

  // Tear down the service only when THIS trip has confirmed-ended. Scoped by
  // tripId so viewing another (non-active) trip can't kill a running one, and
  // skipped entirely while status is still loading.
  useEffect(() => {
    if (!ended) return;
    if (!isBackgroundTrackingSupported()) return;
    void stopBackgroundTrackingForTrip(tripId);
    setTracking(false);
    setBackground(false);
    setPosition(null);
    setHeading(null);
  }, [ended, tripId]);

  return { tracking, lastFixAt, background, position, heading };
}
