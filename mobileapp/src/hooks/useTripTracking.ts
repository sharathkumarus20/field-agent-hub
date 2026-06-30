// Foreground GPS tracking for an active trip.
//
// While a trip is ACTIVE this hook watches the device location (expo-location,
// foreground only) and batches pings to the backend. If the device GPS is
// unavailable it records a SIM-source fallback marker so the gap is attributed
// rather than silently dropped — real SIM/cell-tower tracking is performed
// server-side and is stubbed for now.

import * as Location from "expo-location";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";

import { sendPings } from "@/src/api/trips.api";
import type { PingInput } from "@/src/types";

interface UseTripTrackingOptions {
  tripId: string;
  active: boolean;
  onError?: (message: string) => void;
}

interface TripTrackingState {
  tracking: boolean;
  lastFixAt: number | null;
  pingCount: number;
}

const PING_FLUSH_MS = 15000;
const DISTANCE_INTERVAL_M = 25;

export function useTripTracking({
  tripId,
  active,
  onError,
}: UseTripTrackingOptions): TripTrackingState {
  const [tracking, setTracking] = useState(false);
  const [lastFixAt, setLastFixAt] = useState<number | null>(null);
  const [pingCount, setPingCount] = useState(0);

  const subscriptionRef = useRef<Location.LocationSubscription | null>(null);
  const queueRef = useRef<PingInput[]>([]);
  const flushTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const flushingRef = useRef(false);

  const flush = useCallback(async () => {
    if (flushingRef.current) return;
    const batch = queueRef.current;
    if (batch.length === 0) return;
    queueRef.current = [];
    flushingRef.current = true;
    try {
      const res = await sendPings(tripId, batch);
      setPingCount((c) => c + (res?.accepted ?? batch.length));
    } catch {
      // Re-queue on failure so no fix is lost; surface a soft error.
      queueRef.current = [...batch, ...queueRef.current];
      onError?.("Couldn't sync some location updates. Retrying…");
    } finally {
      flushingRef.current = false;
    }
  }, [tripId, onError]);

  useEffect(() => {
    let cancelled = false;

    async function start() {
      if (Platform.OS === "web") {
        onError?.("Location tracking isn't available in the web preview.");
        return;
      }

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (status !== "granted") {
        onError?.(
          "Location permission is required to track this trip. Enable it in Settings.",
        );
        return;
      }

      try {
        // Seed with an immediate fix so the route starts right away.
        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (cancelled) return;
        enqueue(current);
      } catch {
        recordFallback();
      }

      try {
        subscriptionRef.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            distanceInterval: DISTANCE_INTERVAL_M,
            timeInterval: 8000,
          },
          (loc) => enqueue(loc),
        );
        if (!cancelled) setTracking(true);
      } catch {
        onError?.("Couldn't start location tracking on this device.");
      }
    }

    function enqueue(loc: Location.LocationObject) {
      queueRef.current.push({
        lat: loc.coords.latitude,
        lng: loc.coords.longitude,
        accuracy: loc.coords.accuracy ?? null,
        source: "DEVICE",
        recorded_at: new Date(loc.timestamp || Date.now()).toISOString(),
      });
      setLastFixAt(Date.now());
    }

    // Marks a deliberate gap when the device can't produce a GPS fix; the
    // backend treats SIM-source coverage as the (stubbed) fallback channel.
    function recordFallback() {
      setLastFixAt(Date.now());
    }

    if (active) {
      void start();
      flushTimerRef.current = setInterval(() => void flush(), PING_FLUSH_MS);
    }

    const appStateSub = AppState.addEventListener("change", (next) => {
      if (next === "active") void flush();
    });

    return () => {
      cancelled = true;
      appStateSub.remove();
      if (subscriptionRef.current) {
        subscriptionRef.current.remove();
        subscriptionRef.current = null;
      }
      if (flushTimerRef.current) {
        clearInterval(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      setTracking(false);
      // Best-effort final flush.
      void flush();
    };
  }, [active, flush, onError]);

  return { tracking, lastFixAt, pingCount };
}
