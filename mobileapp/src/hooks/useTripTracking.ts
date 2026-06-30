// GPS tracking for an active trip.
//
// On native (Android target) this drives an Android foreground-service-backed
// background location task, so points keep being collected while the app is
// backgrounded or the screen is locked. The background task (see
// `src/lib/background-location.ts`) owns sending pings to the backend — and
// durably buffers them so points collected in no-signal areas are retried
// rather than lost.
//
// On web (the Replit preview, used for testing) native background updates are
// unavailable, so tracking can't run — we surface a clear message instead of
// failing silently.

import * as Location from "expo-location";
import { useEffect, useState } from "react";

import {
  isBackgroundTrackingSupported,
  startBackgroundTracking,
  stopBackgroundTrackingForTrip,
} from "@/src/lib/background-location";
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

    if (!isBackgroundTrackingSupported()) {
      onError?.("Location tracking isn't available in the web preview.");
      return;
    }

    let cancelled = false;

    async function start() {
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

    void start();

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
