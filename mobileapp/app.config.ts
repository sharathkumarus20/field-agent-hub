import type { ConfigContext, ExpoConfig } from "expo/config";

// Dynamic Expo config. The static base lives in app.json and is passed in as
// `config`; here we only layer on the native Google Maps API key for
// react-native-maps, read from the environment so it is never hardcoded.
//
// In Expo Go no key is needed (Google's bundled key renders the map). The key
// matters only for standalone / dev builds, so we add it exclusively when
// present in the environment. It reuses the same publishable key as the map
// displays (EXPO_PUBLIC_GOOGLE_MAPS_API_KEY); that key must have the Maps SDK
// for Android enabled for production builds.
export default ({ config }: ConfigContext): ExpoConfig => {
  const mapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();

  return {
    ...config,
    name: config.name ?? "Field Agent",
    slug: config.slug ?? "mobile",
    android: {
      ...config.android,
      ...(mapsKey
        ? {
            config: {
              ...(config.android?.config ?? {}),
              googleMaps: { apiKey: mapsKey },
            },
          }
        : {}),
    },
  };
};
