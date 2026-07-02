// Background GPS tracking for an active trip (Android target).
//
// Uses expo-location's background updates backed by a TaskManager task and an
// Android foreground service (persistent notification), so location keeps being
// collected while the app is backgrounded or the screen is locked. The task
// runs in its own JS context when the app is killed, so it cannot rely on any
// in-memory React state: the active trip id is persisted to AsyncStorage and the
// auth token is rehydrated from secure storage before sending pings.
//
// Pings are durably buffered before being POSTed so that points collected in
// no-signal areas (or before an app restart) are never lost: each batch is
// appended to an on-device queue, then the whole queue is flushed. A failed
// send leaves the points queued for the next batch or launch. Every ping carries
// a stable client-generated id so the backend de-duplicates re-sent batches.

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

import { sendPings } from "@/src/api/trips.api";
import { getToken, loadToken } from "@/src/lib/auth-token";
import {
  clearQueue,
  loadQueue,
  makePingId,
  saveQueue,
} from "@/src/lib/ping-queue";
import type { PingInput } from "@/src/types";

export const BACKGROUND_LOCATION_TASK = "fieldagent-background-location";
const ACTIVE_TRIP_KEY = "fieldagent.activeTripId";

const DISTANCE_INTERVAL_M = 10;
const TIME_INTERVAL_MS = 5000;

interface LocationTaskData {
  locations?: Location.LocationObject[];
}

async function readActiveTripId(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(ACTIVE_TRIP_KEY);
  } catch {
    return null;
  }
}

async function writeActiveTripId(tripId: string | null): Promise<void> {
  try {
    if (tripId) await AsyncStorage.setItem(ACTIVE_TRIP_KEY, tripId);
    else await AsyncStorage.removeItem(ACTIVE_TRIP_KEY);
  } catch {
    /* ignore storage failures */
  }
}

// Append the incoming pings to the trip's durable queue, then try to flush the
// whole queue. On success the queue is cleared; on failure the points stay
// buffered so the next batch (or app launch) retries them. The backend
// de-duplicates by client_id, so re-sending an already-stored batch is safe.
async function bufferAndFlush(
  tripId: string,
  incoming: PingInput[],
): Promise<void> {
  const existing = await loadQueue(tripId);
  const pings = [...existing.pings, ...incoming];
  // Persist first so a crash mid-send can't lose the just-collected points.
  await saveQueue(tripId, { pings, sentCount: existing.sentCount });

  if (pings.length === 0) return;
  try {
    const res = await sendPings(tripId, pings);
    await saveQueue(tripId, {
      pings: [],
      sentCount: existing.sentCount + (res?.accepted ?? pings.length),
    });
  } catch {
    // Keep the queue buffered for the next batch / launch.
  }
}

// The task must be defined at module load (before the app finishes booting) so
// the OS can route headless invocations to it. Not available on web.
if (Platform.OS !== "web") {
  TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
    if (error) return;
    const locations = (data as LocationTaskData)?.locations ?? [];
    if (locations.length === 0) return;

    const tripId = await readActiveTripId();
    if (!tripId) return;

    // The HTTP client reads the token synchronously from memory; in a fresh
    // headless context that cache is empty, so rehydrate from secure storage.
    if (!getToken()) await loadToken();
    if (!getToken()) return;

    const incoming: PingInput[] = locations.map((loc) => ({
      client_id: makePingId(),
      lat: loc.coords.latitude,
      lng: loc.coords.longitude,
      accuracy: loc.coords.accuracy ?? null,
      source: "DEVICE",
      recorded_at: new Date(loc.timestamp || Date.now()).toISOString(),
    }));

    await bufferAndFlush(tripId, incoming);
  });
}

export function isBackgroundTrackingSupported(): boolean {
  return Platform.OS !== "web";
}

async function hasStarted(): Promise<boolean> {
  try {
    return await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
  } catch {
    return false;
  }
}

// Idempotent: starts the foreground-service-backed background updates for the
// given trip. Safe to call again if it is already running for the same trip.
export async function startBackgroundTracking(tripId: string): Promise<void> {
  if (!isBackgroundTrackingSupported()) return;
  await writeActiveTripId(tripId);
  if (await hasStarted()) return;

  await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
    accuracy: Location.Accuracy.High,
    distanceInterval: DISTANCE_INTERVAL_M,
    timeInterval: TIME_INTERVAL_MS,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: "Trip tracking active",
      notificationBody: "Your route is being recorded while this trip is active.",
    },
  });
}

// Best-effort final flush of a trip's buffered pings, then drop the queue so a
// completed trip doesn't leave a stale buffer behind. A send may fail here (the
// trip is ending), but continuous in-trip flushing means the queue is normally
// already drained by this point.
async function flushAndClearQueue(tripId: string): Promise<void> {
  const existing = await loadQueue(tripId);
  if (existing.pings.length > 0) {
    try {
      await sendPings(tripId, existing.pings);
    } catch {
      /* trip may already be ended server-side */
    }
  }
  await clearQueue(tripId);
}

// Stops background updates and clears the persisted active trip + its buffer.
export async function stopBackgroundTracking(): Promise<void> {
  const tripId = await readActiveTripId();
  if (!isBackgroundTrackingSupported()) {
    await writeActiveTripId(null);
    if (tripId) await flushAndClearQueue(tripId);
    return;
  }
  if (await hasStarted()) {
    try {
      await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    } catch {
      /* ignore */
    }
  }
  await writeActiveTripId(null);
  if (tripId) await flushAndClearQueue(tripId);
}

// Stops background updates ONLY if the running service belongs to the given
// trip. Prevents a just-completed trip screen (or any non-active trip view) from
// tearing down a different trip's still-running background service.
export async function stopBackgroundTrackingForTrip(
  tripId: string,
): Promise<void> {
  const current = await readActiveTripId();
  if (current && current !== tripId) return;
  await stopBackgroundTracking();
}
