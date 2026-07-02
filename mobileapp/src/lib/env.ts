// Centralized, environment-driven configuration for the mobile app.
//
// The backend base URL is NEVER hardcoded — it is read from Expo public env
// vars (declared in the single .env file; process env takes precedence), which
// are inlined at build time for any key prefixed with `EXPO_PUBLIC_`.
//
// Resolution order for the API base URL:
//   1. EXPO_PUBLIC_API_BASE_URL — explicit, fully-qualified override
//      (set this for staging / production / standalone device builds).
//   2. https://<EXPO_PUBLIC_DOMAIN>/api — derived from the Replit dev domain
//      injected by the dev workflow (Expo bundles run outside the proxy and
//      need an absolute URL to reach the API server during development).
//   3. "/api" — same-origin fallback (web preview behind the shared proxy).

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function readApiBaseUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (typeof explicit === "string" && explicit.trim()) {
    return stripTrailingSlash(explicit.trim());
  }

  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  if (typeof domain === "string" && domain.trim()) {
    return `https://${stripTrailingSlash(domain.trim())}/api`;
  }

  return "/api";
}

export const env = {
  apiBaseUrl: readApiBaseUrl(),
  appName:
    (process.env.EXPO_PUBLIC_APP_NAME as string | undefined)?.trim() ||
    "Field Agent",
  // Optional Google Maps key — when present, the real map provider can be used
  // in place of the placeholder map. Never hardcode the key in source.
  googleMapsApiKey:
    (process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ||
    "",
} as const;
