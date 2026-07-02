// GPS tracking for an active trip.
//
// On native (Android target) this drives an Android foreground-service-backed
// background location task, so points keep being collected while the app is
// backgrounded or the screen is locked. The background task (see
// `src/lib/background-location.ts`) owns sending pings to the backend — and
// durably buffers them so points collected in no-signal areas are retried
// rather than lost.
//
// On web (the Replit preview, used for testing) background updates are
// unavailable, so we fall back to a foreground watch backed by the browser's
// Geolocation API: while this screen is open, positions stream to the backend
// the same way native pings do. Closing the tab pauses tracking (web is a
// preview surface — the Android build is the real tracking target).

import * as Location from "expo-location";
import { useEffect, useState } from "react";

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

interface TripTrackingState {
  tracking: boolean;
  lastFixAt: number | null;
}

export function useTripTracking({
  tripId,
  status,
  onError,
}: UseTripTrackingOptions): TripTrackingState {
  const [tracking, setTracking] = useState(false);
  const [lastFixAt, setLastFixAt] = useState<number | null>(null);

  const active = status === "ACTIVE";
  // Only a confirmed end of THIS trip should tear down its service.
  const ended = status === "COMPLETED" || status === "CANCELLED";

  // Start/keep the background location service while the trip is active.
  useEffect(() => {
    if (!active) return;

    // Web fallback: no background service exists, but the browser's
    // Geolocation API (via expo-location's web build) can stream positions
    // while this screen stays open. Pings go straight to the backend — the
    // durable queue is a native concern.
    if (!isBackgroundTrackingSupported()) {
      let cancelled = false;
      let sub: Location.LocationSubscription | null = null;

      (async () => {
        try {
          if (typeof navigator === "undefined" || !navigator.geolocation) {
            throw new Error("no geolocation");
          }
          const fg = await Location.requestForegroundPermissionsAsync();
          if (cancelled) return;
          if (fg.status !== "granted") throw new Error("permission denied");

          sub = await Location.watchPositionAsync(
            {
              accuracy: Location.Accuracy.High,
              timeInterval: 8000,
              distanceInterval: 15,
            },
            (loc) => {
              setLastFixAt(Date.now());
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
          setTracking(true);
        } catch {
          if (!cancelled) {
            onError?.(
              "Live tracking needs location access. Allow it in your browser — or use the Android app for background tracking.",
            );
          }
        }
      })();

      return () => {
        cancelled = true;
        sub?.remove();
        sub = null;
        setTracking(false);
      };
    }

    let cancelled = false;

    async function start() {
      // Everything below is awaited inside this function and the call site
      // attaches a catch, so a failing permission/service call can never
      // surface as an unhandled promise rejection.
      const fg = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (fg.status !== "granted") {
        onError?.(
          "Location permission is required to track this trip. Enable it in Settings.",
        );
        return;
      }

      // Background permission lets tracking continue when the screen locks. If
      // the agent only grants "while in use", the foreground service still keeps
      // collecting while the app is open — so warn but continue.
      const bg = await Location.requestBackgroundPermissionsAsync();
      if (cancelled) return;
      if (bg.status !== "granted") {
        onError?.(
          "Allow location \u201cAll the time\u201d so trips keep tracking when your screen is locked.",
        );
      }

      try {
        await startBackgroundTracking(tripId);
        if (!cancelled) {
          setTracking(true);
          setLastFixAt(Date.now());
        }
      } catch {
        onError?.("Couldn't start location tracking on this device.");
      }
    }

    start().catch(() => {
      if (!cancelled) {
        onError?.("Couldn't start location tracking on this device.");
      }
    });

    return () => {
      // Navigating away must NOT stop the service — tracking continues in the
      // background. We only drop the local UI flag here.
      cancelled = true;
      setTracking(false);
    };
  }, [active, tripId, onError]);

  // Tear down the service only when THIS trip has confirmed-ended. Scoped by
  // tripId so viewing another (non-active) trip can't kill a running one, and
  // skipped entirely while status is still loading.
  useEffect(() => {
    if (!ended) return;
    if (!isBackgroundTrackingSupported()) return;
    void stopBackgroundTrackingForTrip(tripId);
    setTracking(false);
  }, [ended, tripId]);

  return { tracking, lastFixAt };
}
