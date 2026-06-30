import { Feather } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import { GoogleRouteMap } from "@/src/components/GoogleRouteMap";
import { getMapProvider, makeProjector } from "@/src/lib/maps";
import type { RouteResponse } from "@/src/types";

interface RouteMapProps {
  route: RouteResponse | null;
  /** Index into route.points to highlight (trip playback). */
  playbackIndex?: number;
  height?: number;
}

function isUntracked(type: string): boolean {
  return /untrack|gap/i.test(type);
}

/**
 * Trip route renderer.
 *
 * Chooses a map provider at runtime: when EXPO_PUBLIC_GOOGLE_MAPS_API_KEY is
 * set (and on a native platform), the real Google Maps provider renders the
 * route; otherwise the self-contained SVG placeholder is used. Both preserve
 * tracked vs untracked styling and trip playback — see src/lib/maps.ts.
 */
export function RouteMap({ route, playbackIndex, height = 280 }: RouteMapProps) {
  // react-native-webview has no web build, so the real Google provider is only
  // used on native platforms. The web preview always falls back to the SVG
  // placeholder (full device/map flows require an Expo Go / device build).
  if (getMapProvider() === "google" && Platform.OS !== "web") {
    return <GoogleRouteMap route={route} playbackIndex={playbackIndex} height={height} />;
  }

  return <PlaceholderRouteMap route={route} playbackIndex={playbackIndex} height={height} />;
}

/**
 * Placeholder route renderer.
 *
 * Draws the trip route with react-native-svg (no map SDK / API key required).
 * Tracked legs are solid; untracked legs (GPS gaps) are dashed and amber so
 * they are clearly distinguishable.
 */
function PlaceholderRouteMap({ route, playbackIndex, height = 280 }: RouteMapProps) {
  const colors = useColors();

  const SIZE = 1000; // SVG viewBox is a 1000x1000 square; container scales it.

  const geometry = useMemo(() => {
    if (!route || route.points.length === 0) return null;
    const project = makeProjector(route.points);
    const pts = route.points.map((p) => {
      const u = project(p);
      return { x: u.x * SIZE, y: u.y * SIZE };
    });

    const segments = route.segments.map((seg) => {
      const a = project(seg.start);
      const b = project(seg.end);
      return {
        x1: a.x * SIZE,
        y1: a.y * SIZE,
        x2: b.x * SIZE,
        y2: b.y * SIZE,
        untracked: isUntracked(seg.type),
      };
    });

    return { pts, segments };
  }, [route]);

  const gridLines = useMemo(() => {
    const lines: number[] = [];
    for (let i = 1; i < 6; i += 1) lines.push((SIZE / 6) * i);
    return lines;
  }, []);

  const hasGeometry = geometry && geometry.pts.length > 0;
  const marker =
    hasGeometry &&
    playbackIndex != null &&
    playbackIndex >= 0 &&
    playbackIndex < geometry.pts.length
      ? geometry.pts[playbackIndex]
      : null;

  return (
    <View
      style={[
        styles.container,
        {
          height,
          backgroundColor: colors.muted,
          borderColor: colors.border,
          borderRadius: colors.radius + 4,
        },
      ]}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${SIZE} ${SIZE}`}>
        <Rect x={0} y={0} width={SIZE} height={SIZE} fill={colors.muted} />
        {gridLines.map((g) => (
          <React.Fragment key={`g${g}`}>
            <Line
              x1={g}
              y1={0}
              x2={g}
              y2={SIZE}
              stroke={colors.border}
              strokeWidth={1}
            />
            <Line
              x1={0}
              y1={g}
              x2={SIZE}
              y2={g}
              stroke={colors.border}
              strokeWidth={1}
            />
          </React.Fragment>
        ))}

        {hasGeometry
          ? geometry.segments.map((seg, i) => (
              <Line
                key={`s${i}`}
                x1={seg.x1}
                y1={seg.y1}
                x2={seg.x2}
                y2={seg.y2}
                stroke={seg.untracked ? colors.untracked : colors.tracked}
                strokeWidth={seg.untracked ? 5 : 7}
                strokeDasharray={seg.untracked ? "16 14" : undefined}
                strokeLinecap="round"
              />
            ))
          : null}

        {/* When there are no segments yet, connect raw points so a nascent
            trip still shows its path. */}
        {hasGeometry && geometry.segments.length === 0 && geometry.pts.length > 1 ? (
          <Path
            d={geometry.pts
              .map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`)
              .join(" ")}
            stroke={colors.tracked}
            strokeWidth={7}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {hasGeometry ? (
          <>
            <Circle
              cx={geometry.pts[0].x}
              cy={geometry.pts[0].y}
              r={16}
              fill={colors.success}
              stroke="#ffffff"
              strokeWidth={4}
            />
            <Circle
              cx={geometry.pts[geometry.pts.length - 1].x}
              cy={geometry.pts[geometry.pts.length - 1].y}
              r={16}
              fill={colors.destructive}
              stroke="#ffffff"
              strokeWidth={4}
            />
          </>
        ) : null}

        {marker ? (
          <>
            <Circle cx={marker.x} cy={marker.y} r={28} fill={colors.primary} opacity={0.25} />
            <Circle
              cx={marker.x}
              cy={marker.y}
              r={13}
              fill={colors.primary}
              stroke="#ffffff"
              strokeWidth={4}
            />
          </>
        ) : null}
      </Svg>

      {!hasGeometry ? (
        <View style={styles.empty} pointerEvents="none">
          <Feather name="map-pin" size={28} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            No location points yet
          </Text>
        </View>
      ) : null}

      <View
        style={[styles.providerTag, { backgroundColor: colors.card, borderColor: colors.border }]}
        pointerEvents="none"
      >
        <Feather name="map" size={12} color={colors.mutedForeground} />
        <Text style={[styles.providerText, { color: colors.mutedForeground }]}>
          Schematic route
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%", overflow: "hidden", borderWidth: 1 },
  empty: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  emptyText: { fontFamily: "Inter_500Medium", fontSize: 14 },
  providerTag: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  providerText: { fontFamily: "Inter_500Medium", fontSize: 11 },
});
