// Durable, on-device buffer for trip GPS pings.
//
// Pings are queued here and flushed to the backend by `useTripTracking`. The
// queue is persisted with AsyncStorage so that points collected while the
// network is down — or before an app restart — are never lost: on the next
// launch the active trip rehydrates its pending pings and keeps retrying.

import AsyncStorage from "@react-native-async-storage/async-storage";

import type { PingInput } from "@/src/types";

const KEY_PREFIX = "fieldagent.pingqueue.";

export interface PersistedQueue {
  // Pings collected but not yet acknowledged by the backend.
  pings: PingInput[];
  // Running count of pings the backend has accepted (for UI continuity).
  sentCount: number;
}

const EMPTY: PersistedQueue = { pings: [], sentCount: 0 };

function storageKey(tripId: string): string {
  return `${KEY_PREFIX}${tripId}`;
}

export async function loadQueue(tripId: string): Promise<PersistedQueue> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(tripId));
    if (!raw) return { ...EMPTY };
    const parsed = JSON.parse(raw) as Partial<PersistedQueue> | null;
    return {
      pings: Array.isArray(parsed?.pings) ? (parsed!.pings as PingInput[]) : [],
      sentCount:
        typeof parsed?.sentCount === "number" ? parsed!.sentCount : 0,
    };
  } catch {
    return { ...EMPTY };
  }
}

export async function saveQueue(
  tripId: string,
  data: PersistedQueue,
): Promise<void> {
  try {
    await AsyncStorage.setItem(storageKey(tripId), JSON.stringify(data));
  } catch {
    /* best-effort: a failed write just means we retry persistence next tick */
  }
}

export async function clearQueue(tripId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(storageKey(tripId));
  } catch {
    /* ignore */
  }
}

// Stable, collision-resistant id minted on the device for each ping. The
// backend uses it to drop duplicates when a batch is re-sent after a lost ack.
export function makePingId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
