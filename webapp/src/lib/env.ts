// Centralized, environment-driven configuration.
// The backend base URL is NEVER hardcoded — it is read from Vite env vars
// (declared in the single .env file; process env takes precedence). Falls back
// to the same-origin "/api" path which works behind the shared reverse proxy.

function readApiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_BASE_URL;
  const value = typeof raw === "string" && raw.trim() ? raw.trim() : "/api";
  // Strip trailing slash for predictable joins.
  return value.replace(/\/+$/, "");
}

export const env = {
  apiBaseUrl: readApiBaseUrl(),
  appName: (import.meta.env.VITE_APP_NAME as string | undefined) ?? "Web Admin",
  // Optional Google Maps key — when present, the real map provider can be used.
  googleMapsApiKey:
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? "",
} as const;
