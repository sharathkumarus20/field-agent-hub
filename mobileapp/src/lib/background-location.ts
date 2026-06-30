// Background GPS tracking for an active trip (Android target).
//
// Uses expo-location's background updates backed by a TaskManager task and an
// Android foreground service (persistent notification), so location keeps being
// collected while the app is backgrounded or the screen is locked. The task
// runs in its own JS context when the app is killed, so it cannot rely on any
// in-memory React state: the active trip id is persisted to AsyncStorage and the
// auth token is rehydrated from secure storage before sending pings.
//
// Pings are POSTed straight to the backend from the task. Sends are best-effort
// here; durable buffering for no-signal areas is handled separately.

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

import { sendPings } from "@/src/api/trips.api";
import { getToken, loadToken } from "@/src/lib/auth-token";
import type { PingInput } from "@/src/types";

export const BACKGROUND_LOCATION_TASK = "fieldagent-background-location";
const ACTIVE_TRIP_KEY = "fieldagent.activeTripId";

const DISTANCE_INTERVAL_M = 25;
const TIME_INTERVAL_MS = 8000;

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

    const batch: PingInput[] = locations.map((loc) => ({
      lat: loc.coords.latitude,
      lng: loc.coords.longitude,
      accuracy: loc.coords.accuracy ?? null,
      source: "DEVICE",
      recorded_at: new Date(loc.timestamp || Date.now()).toISOString(),
    }));

    try {
      await sendPings(tripId, batch);
    } catch {
      // Best-effort: dropped points still surface as untracked segments.
    }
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

// Stops background updates and clears the persisted active trip.
export async function stopBackgroundTracking(): Promise<void> {
  if (!isBackgroundTrackingSupported()) {
    await writeActiveTripId(null);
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
