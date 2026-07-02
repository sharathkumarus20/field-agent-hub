// Projection helpers for the self-contained SVG placeholder map (used on web,
// where there is no native map module). Coordinates are projected into a [0,1]
// square so route points, segments, and pins share one frame of reference. The
// real device map is native `react-native-maps` and needs no projection.

import type { RoutePoint } from "@/src/types";

export interface ProjectedPoint {
  x: number;
  y: number;
}

type LatLng = Pick<RoutePoint, "lat" | "lng">;

/**
 * Builds a projector that maps geographic coordinates into a [0,1] square,
 * preserving aspect ratio. Bounds are derived once from `points` so every
 * coordinate (route points and segment endpoints) shares one frame of
 * reference and lines up on the placeholder canvas.
 */
export function makeProjector(
  points: LatLng[],
  padding = 0.12,
): (point: LatLng) => ProjectedPoint {
  if (points.length === 0) {
    return () => ({ x: 0.5, y: 0.5 });
  }

  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const spanLat = maxLat - minLat || 1e-6;
  const spanLng = maxLng - minLng || 1e-6;
  const span = Math.max(spanLat, spanLng);

  // Center the (possibly smaller) axis within the square.
  const offsetX = (span - spanLng) / 2;
  const offsetY = (span - spanLat) / 2;
  const usable = 1 - padding * 2;

  return (point: LatLng) => {
    const nx = (point.lng - minLng + offsetX) / span;
    // Invert Y so north is up.
    const ny = 1 - (point.lat - minLat + offsetY) / span;
    return { x: padding + nx * usable, y: padding + ny * usable };
  };
}

/**
 * Projects an array of points into the [0,1] square using shared bounds.
 */
export function projectPoints(
  points: LatLng[],
  padding = 0.12,
): ProjectedPoint[] {
  const project = makeProjector(points, padding);
  return points.map(project);
}
