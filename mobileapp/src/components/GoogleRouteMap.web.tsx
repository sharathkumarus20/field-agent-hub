// Web stub for GoogleRouteMap.
//
// `react-native-maps` has no web build, so importing the native implementation
// on web would break the bundle. Metro resolves this `.web.tsx` for the web
// platform instead, keeping `react-native-maps` out of the web bundle entirely.
// RouteMap always renders the SVG placeholder on web, so this is never mounted —
// it exists only to shadow the native module during web bundling.

import type { DirectionStep, RouteResponse } from "@/src/types";

interface MapLatLng {
  lat: number;
  lng: number;
}

interface GoogleRouteMapProps {
  route: RouteResponse | null;
  playbackIndex?: number;
  destination?: MapLatLng | null;
  origin?: MapLatLng | null;
  active?: boolean;
  livePosition?: MapLatLng | null;
  liveHeading?: number | null;
  liveSpeed?: number | null;
  plannedRoute?: MapLatLng[] | null;
  guidanceRoute?: MapLatLng[] | null;
  guidanceSteps?: DirectionStep[] | null;
  height?: number;
}

export function GoogleRouteMap(_props: GoogleRouteMapProps): null {
  return null;
}
