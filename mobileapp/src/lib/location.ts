// Cross-platform current-location helper.
//
// expo-location has a real web implementation backed by the browser's
// Geolocation API, so the same call path works on native (GPS) and on the web
// preview (browser permission prompt). Failures are normal — the preview
// iframe may block geolocation, the user may deny the prompt, or a device may
// have no fix — so callers that can proceed without a position should use
// `getCurrentLocationOrNull` instead of the throwing variant.

import * as Location from "expo-location";
import { Platform } from "react-native";

export interface LatLng {
  lat: number;
  lng: number;
}

const WEB_TIMEOUT_MS = 8000;
// Native fixes can hang indefinitely while the GPS warms up (cold start, indoors,
// weak signal). Cap the wait so callers never spin forever; on timeout we fall
// back to the OS's last-known position.
const NATIVE_TIMEOUT_MS = 12000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Timed out getting your location.")),
      ms,
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export async function getCurrentLocation(): Promise<LatLng> {
  if (
    Platform.OS === "web" &&
    (typeof navigator === "undefined" || !navigator.geolocation)
  ) {
    throw new Error("Location isn't available in this browser.");
  }

  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted") {
    throw new Error("Location permission is required.");
  }

  if (Platform.OS === "web") {
    // Browsers can leave a geolocation request pending indefinitely (e.g. a
    // sandboxed iframe that never resolves the permission) — cap the wait so
    // flows that are best-effort can move on.
    const pos = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      WEB_TIMEOUT_MS,
    );
    return { lat: pos.coords.latitude, lng: pos.coords.longitude };
  }

  // Native: request a fresh fix but race it against a timeout, because
  // getCurrentPositionAsync can otherwise hang forever waiting for the GPS to
  // warm up. `Balanced` acquires a usable fix far faster than `High` and is
  // plenty accurate for an origin / distance estimate. If the fresh fix times
  // out, fall back to the OS's last-known position so the UI never spins
  // indefinitely.
  try {
    const pos = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      NATIVE_TIMEOUT_MS,
    );
    return { lat: pos.coords.latitude, lng: pos.coords.longitude };
  } catch (err) {
    const last = await Location.getLastKnownPositionAsync();
    if (last) {
      return { lat: last.coords.latitude, lng: last.coords.longitude };
    }
    throw err;
  }
}

/** Best-effort variant: resolves to null instead of throwing. */
export async function getCurrentLocationOrNull(): Promise<LatLng | null> {
  try {
    return await getCurrentLocation();
  } catch {
    return null;
  }
}

const EARTH_RADIUS_M = 6371000;
const toRad = (d: number) => (d * Math.PI) / 180;

interface PlanarXY {
  x: number;
  y: number;
}

// Project a coordinate to local planar metres relative to `ref`. Good enough
// for the short distances involved in off-route detection (equirectangular
// approximation) and far cheaper than repeated haversine calls.
function toLocalXY(p: { lat: number; lng: number }, ref: { lat: number; lng: number }): PlanarXY {
  return {
    x: toRad(p.lng - ref.lng) * Math.cos(toRad(ref.lat)) * EARTH_RADIUS_M,
    y: toRad(p.lat - ref.lat) * EARTH_RADIUS_M,
  };
}

// Shortest distance (metres) from `p` to the segment a–b.
function pointToSegmentMeters(
  p: { lat: number; lng: number },
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const P = toLocalXY(p, a);
  const B = toLocalXY(b, a);
  const len2 = B.x * B.x + B.y * B.y;
  if (len2 === 0) return Math.hypot(P.x, P.y);
  let t = (P.x * B.x + P.y * B.y) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(P.x - t * B.x, P.y - t * B.y);
}

/**
 * Shortest distance (metres) from a point to a polyline (the closest of all its
 * segments). Used to detect when an agent has drifted off the drawn route so
 * the map can request a fresh one. Returns Infinity for an empty path.
 */
export function distanceToPolylineMeters(
  point: { lat: number; lng: number },
  path: { lat: number; lng: number }[],
): number {
  if (path.length === 0) return Infinity;
  if (path.length === 1) {
    const only = toLocalXY(point, path[0]);
    return Math.hypot(only.x, only.y);
  }
  let min = Infinity;
  for (let i = 0; i < path.length - 1; i += 1) {
    const d = pointToSegmentMeters(point, path[i], path[i + 1]);
    if (d < min) min = d;
  }
  return min;
}
