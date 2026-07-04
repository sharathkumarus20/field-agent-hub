// Placeholder map provider used until a real Maps key is configured.
// Renders a schematic, self-contained SVG of the route so untracked segments
// are clearly visible without any third-party dependency or network call.

import { useMemo } from "react";
import type { LatLng, MapViewProps } from "@/lib/map/types";

interface XY {
  x: number;
  y: number;
}

function project(points: LatLng[], width: number, height: number, pad: number): XY[] {
  if (points.length === 0) return [];
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  let minLat = Math.min(...lats);
  let maxLat = Math.max(...lats);
  let minLng = Math.min(...lngs);
  let maxLng = Math.max(...lngs);
  // Avoid divide-by-zero for a single point or a straight line.
  if (maxLat - minLat < 1e-6) {
    minLat -= 0.0005;
    maxLat += 0.0005;
  }
  if (maxLng - minLng < 1e-6) {
    minLng -= 0.0005;
    maxLng += 0.0005;
  }
  const w = width - pad * 2;
  const h = height - pad * 2;
  return points.map((p) => ({
    x: pad + ((p.lng - minLng) / (maxLng - minLng)) * w,
    // Latitude grows upward, screen y grows downward → invert.
    y: pad + (1 - (p.lat - minLat) / (maxLat - minLat)) * h,
  }));
}

export function PlaceholderMap({
  markers = [],
  polylines = [],
  highlight = null,
  emptyMessage = "Map preview",
  className,
}: MapViewProps) {
  const width = 800;
  const height = 460;
  const pad = 36;

  const allPoints = useMemo<LatLng[]>(() => {
    const pts: LatLng[] = [];
    polylines.forEach((pl) => pts.push(...pl.path));
    markers.forEach((m) => pts.push(m.position));
    if (highlight) pts.push(highlight);
    return pts;
  }, [polylines, markers, highlight]);

  const hasGeometry = allPoints.length > 0;

  const { projectedPolylines, projectedMarkers, projectedHighlight } = useMemo(() => {
    if (!hasGeometry) {
      return {
        projectedPolylines: [] as { variant: string; pts: XY[] }[],
        projectedMarkers: [] as { xy: XY; kind: string; label?: string }[],
        projectedHighlight: null as XY | null,
      };
    }
    // Build a single projection over the combined extent so all layers align.
    const combined = project(allPoints, width, height, pad);
    let cursor = 0;
    const projectedPolylines = polylines.map((pl) => {
      const pts = combined.slice(cursor, cursor + pl.path.length);
      cursor += pl.path.length;
      return { variant: pl.variant ?? "tracked", pts };
    });
    const projectedMarkers = markers.map((m, i) => ({
      xy: combined[cursor + i],
      kind: m.kind ?? "default",
      label: m.label,
    }));
    cursor += markers.length;
    const projectedHighlight = highlight ? combined[cursor] : null;
    return { projectedPolylines, projectedMarkers, projectedHighlight };
  }, [allPoints, hasGeometry, polylines, markers, highlight]);

  const markerColor = (kind: string) => {
    switch (kind) {
      case "start":
        return "hsl(142 70% 45%)";
      case "end":
        return "hsl(0 75% 55%)";
      case "destination":
        return "hsl(221 83% 53%)";
      case "current":
        return "hsl(38 92% 50%)";
      default:
        return "hsl(221 83% 53%)";
    }
  };

  return (
    <div
      className={className}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        minHeight: 280,
        borderRadius: 12,
        overflow: "hidden",
        background:
          "repeating-linear-gradient(0deg, hsl(210 16% 96%), hsl(210 16% 96%) 23px, hsl(210 16% 93%) 24px), repeating-linear-gradient(90deg, transparent, transparent 23px, hsl(210 16% 93%) 24px)",
      }}
      data-testid="placeholder-map"
    >
      <span
        style={{
          position: "absolute",
          top: 10,
          left: 12,
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: 0.3,
          color: "hsl(215 16% 47%)",
          background: "hsl(0 0% 100% / 0.7)",
          padding: "2px 8px",
          borderRadius: 999,
        }}
      >
        Map preview · provide a Maps key for live maps
      </span>

      {!hasGeometry ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "hsl(215 16% 47%)",
            fontSize: 14,
          }}
        >
          {emptyMessage}
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="xMidYMid meet"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
        >
          {projectedPolylines.map((pl, idx) => {
            if (pl.pts.length < 2) return null;
            const d = pl.pts
              .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
              .join(" ");
            const planned = pl.variant === "planned";
            const untracked = pl.variant === "untracked";
            return (
              <path
                key={idx}
                d={d}
                fill="none"
                stroke={untracked ? "hsl(0 75% 55%)" : "hsl(221 83% 53%)"}
                strokeWidth={planned ? 3 : untracked ? 3 : 4}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={
                  planned ? "1 8" : untracked ? "2 10" : undefined
                }
                opacity={planned ? 0.4 : untracked ? 0.9 : 1}
              />
            );
          })}

          {projectedMarkers.map((m, idx) =>
            m.xy ? (
              <g key={idx}>
                <circle
                  cx={m.xy.x}
                  cy={m.xy.y}
                  r={7}
                  fill={markerColor(m.kind)}
                  stroke="white"
                  strokeWidth={2.5}
                />
                {m.label ? (
                  <text
                    x={m.xy.x + 10}
                    y={m.xy.y + 4}
                    fontSize={12}
                    fontWeight={600}
                    fill="hsl(222 47% 20%)"
                  >
                    {m.label}
                  </text>
                ) : null}
              </g>
            ) : null,
          )}

          {projectedHighlight ? (
            <g>
              <circle
                cx={projectedHighlight.x}
                cy={projectedHighlight.y}
                r={11}
                fill="hsl(38 92% 50% / 0.25)"
              />
              <circle
                cx={projectedHighlight.x}
                cy={projectedHighlight.y}
                r={6}
                fill="hsl(38 92% 50%)"
                stroke="white"
                strokeWidth={2.5}
              />
            </g>
          ) : null}
        </svg>
      )}
    </div>
  );
}
