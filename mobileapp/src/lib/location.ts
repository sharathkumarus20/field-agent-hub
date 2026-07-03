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
const toDeg = (r: number) => (r * 180) / Math.PI;

/** Great-circle distance in metres (haversine) between two coordinates. */
export function metersBetween(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial compass bearing (degrees, 0–360, clockwise from north) from a → b. */
export function bearingBetween(a: LatLng, b: LatLng): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * The point reached by travelling `distanceM` metres from `from` along
 * `bearingDeg`. Used to offset the navigation camera ahead of the agent so the
 * marker sits in the lower third of the screen (Google-Maps look-ahead view).
 */
export function destinationPoint(
  from: LatLng,
  bearingDeg: number,
  distanceM: number,
): LatLng {
  const br = toRad(bearingDeg);
  const lat1 = toRad(from.lat);
  const lng1 = toRad(from.lng);
  const dr = distanceM / EARTH_RADIUS_M;
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(dr) +
      Math.cos(lat1) * Math.sin(dr) * Math.cos(br),
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(br) * Math.sin(dr) * Math.cos(lat1),
      Math.cos(dr) - Math.sin(lat1) * Math.sin(lat2),
    );
  return { lat: toDeg(lat2), lng: ((toDeg(lng2) + 540) % 360) - 180 };
}

/** Smallest absolute angular difference (0–180°) between two headings. */
export function headingDeltaDeg(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

/**
 * Circular exponential low-pass for a heading, so the navigation arrow / camera
 * ease toward the new bearing instead of snapping (prevents compass/GPS jitter
 * and never takes the long way around the 0°/360° wrap). `alpha` in [0,1] is the
 * weight of the new reading (higher = more responsive, lower = smoother).
 */
export function smoothHeadingDeg(prev: number, next: number, alpha: number): number {
  const p = toRad(prev);
  const n = toRad(next);
  const x = (1 - alpha) * Math.cos(p) + alpha * Math.cos(n);
  const y = (1 - alpha) * Math.sin(p) + alpha * Math.sin(n);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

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

/**
 * Nearest point ON a polyline to `point`, but only when the point is within
 * `maxSnapM` metres of the line — otherwise null. Used to snap the displayed
 * navigation marker to the drawn road (a Google-Maps touch that hides GPS
 * jitter) while a genuine deviation (beyond the threshold) is left unsnapped so
 * the reroute logic can react.
 */
export function nearestOnPolyline(
  point: LatLng,
  path: LatLng[],
  maxSnapM: number,
): LatLng | null {
  if (path.length === 0) return null;
  if (path.length === 1) {
    return metersBetween(point, path[0]) <= maxSnapM ? path[0] : null;
  }
  let best: LatLng | null = null;
  let bestD = Infinity;
  for (let i = 0; i < path.length - 1; i += 1) {
    const a = path[i];
    const b = path[i + 1];
    const P = toLocalXY(point, a);
    const B = toLocalXY(b, a);
    const len2 = B.x * B.x + B.y * B.y;
    let t = len2 === 0 ? 0 : (P.x * B.x + P.y * B.y) / len2;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(P.x - t * B.x, P.y - t * B.y);
    if (d < bestD) {
      bestD = d;
      best = { lat: a.lat + t * (b.lat - a.lat), lng: a.lng + t * (b.lng - a.lng) };
    }
  }
  return bestD <= maxSnapM ? best : null;
}
