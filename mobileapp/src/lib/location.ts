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

  const request = Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  });
  // Browsers can leave a geolocation request pending indefinitely (e.g. a
  // sandboxed iframe that never resolves the permission) — cap the wait so
  // flows that are best-effort can move on.
  const pos =
    Platform.OS === "web" ? await withTimeout(request, WEB_TIMEOUT_MS) : await request;
  return { lat: pos.coords.latitude, lng: pos.coords.longitude };
}

/** Best-effort variant: resolves to null instead of throwing. */
export async function getCurrentLocationOrNull(): Promise<LatLng | null> {
  try {
    return await getCurrentLocation();
  } catch {
    return null;
  }
}
