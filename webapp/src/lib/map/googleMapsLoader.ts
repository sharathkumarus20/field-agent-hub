// Loads the Google Maps JavaScript API on demand (browser only).
//
// A single shared promise ensures the script is injected once even if several
// map instances mount concurrently. The key is passed in from env — never
// hardcoded here.

/* eslint-disable @typescript-eslint/no-explicit-any */

let loaderPromise: Promise<any> | null = null;

const CALLBACK_NAME = "__webAdminInitGoogleMaps__";

// Google invokes `window.gm_authFailure` when the API key is rejected (invalid
// key, Maps JavaScript API not enabled, or referrer restriction). This is
// distinct from a script network error: the script loads and the callback
// fires, but the map renders Google's "couldn't load correctly" overlay and its
// objects (LatLngBounds, etc.) misbehave. We surface it so providers can fall
// back to the placeholder instead of rendering a broken map.
let authFailed = false;
const authFailureListeners = new Set<() => void>();

function registerAuthFailureHandler() {
  if (typeof window === "undefined") return;
  const w = window as any;
  if (w.__webAdminGmAuthHandlerRegistered) return;
  w.__webAdminGmAuthHandlerRegistered = true;
  w.gm_authFailure = () => {
    authFailed = true;
    authFailureListeners.forEach((cb) => {
      try {
        cb();
      } catch {
        /* ignore listener errors */
      }
    });
  };
}

export function isGoogleMapsAuthFailed(): boolean {
  return authFailed;
}

export function onGoogleMapsAuthFailure(cb: () => void): () => void {
  authFailureListeners.add(cb);
  return () => {
    authFailureListeners.delete(cb);
  };
}

export function loadGoogleMaps(apiKey: string): Promise<any> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error("Google Maps can only load in the browser"));
  }

  const w = window as any;
  if (w.google?.maps) {
    return Promise.resolve(w.google.maps);
  }
  if (loaderPromise) {
    return loaderPromise;
  }
  if (!apiKey) {
    return Promise.reject(new Error("Missing Google Maps API key"));
  }

  registerAuthFailureHandler();

  loaderPromise = new Promise((resolve, reject) => {
    w[CALLBACK_NAME] = () => {
      resolve(w.google.maps);
    };
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey,
    )}&callback=${CALLBACK_NAME}`;
    script.async = true;
    script.defer = true;
    script.onerror = () => {
      // Allow a later retry if loading failed (e.g. transient network error).
      loaderPromise = null;
      reject(new Error("Failed to load the Google Maps script"));
    };
    document.head.appendChild(script);
  });

  return loaderPromise;
}
