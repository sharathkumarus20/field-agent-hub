import { Feather } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import { GoogleRouteMap } from "@/src/components/GoogleRouteMap";
import { makeProjector } from "@/src/lib/maps";
import type { DirectionStep, RouteResponse } from "@/src/types";

export interface MapLatLng {
  lat: number;
  lng: number;
}

interface RouteMapProps {
  route: RouteResponse | null;
  /** Index into route.points to highlight (trip playback). */
  playbackIndex?: number;
  /** Trip destination — drawn as a pin so a planned trip shows where it's headed. */
  destination?: MapLatLng | null;
  /**
   * Agent's current position (pre-start). With a destination, a solid
   * "planned route" line is drawn between the two.
   */
  origin?: MapLatLng | null;
  /** True while the trip is ACTIVE (drives the moving dot + camera follow). */
  active?: boolean;
  /** Freshest live GPS fix when the foreground watch is running (optional). */
  livePosition?: MapLatLng | null;
  /**
   * Fused device travel heading (degrees, 0–360) for the live marker + camera.
   * Comes from `useNavigationLocation` (GPS course/compass), NOT the route line,
   * so the navigation arrow points where the agent is actually going.
   */
  liveHeading?: number | null;
  /** Ground speed (m/s) of the live fix — reserved for adaptive camera tuning. */
  liveSpeed?: number | null;
  /** Actual road route (decoded Directions polyline) to the destination. */
  plannedRoute?: MapLatLng[] | null;
  /**
   * Live road route (decoded Directions polyline) from the current position to
   * the destination, drawn as a solid guidance line while the trip is ACTIVE.
   */
  guidanceRoute?: MapLatLng[] | null;
  /** Per-step turn maneuvers for the live guidance route (turn-by-turn banner). */
  guidanceSteps?: DirectionStep[] | null;
  /**
   * Selected mode of transport (e.g. FOUR_WHEELER, WALKING). Badges the live
   * navigation marker with the matching vehicle icon and, for WALKING, draws the
   * route as a dotted line (Google-Maps style).
   */
  transport?: string | null;
  /** Tap-to-open the full-screen navigation view (inline preview only). */
  onExpand?: () => void;
  /** True when rendered inside the full-screen navigation modal (fills parent). */
  fullscreen?: boolean;
  height?: number;
}

function isUntracked(type: string): boolean {
  return /untrack|gap/i.test(type);
}

/**
 * Trip route renderer.
 *
 * On a device (native) it renders a real, interactive Google map via
 * `react-native-maps` — which works in Expo Go without an API key and reads the
 * production key from env at build time. On web (the Replit preview, which has
 * no native map module) it falls back to the self-contained SVG placeholder.
 * Both preserve tracked vs untracked styling, the destination pin, and trip
 * playback.
 */
export function RouteMap({
  route,
  playbackIndex,
  destination,
  origin,
  active,
  livePosition,
  liveHeading,
  liveSpeed,
  plannedRoute,
  guidanceRoute,
  guidanceSteps,
  transport,
  onExpand,
  fullscreen,
  height = 280,
}: RouteMapProps) {
  if (Platform.OS !== "web") {
    return (
      <GoogleRouteMap
        route={route}
        playbackIndex={playbackIndex}
        destination={destination}
        origin={origin}
        active={active}
        livePosition={livePosition}
        liveHeading={liveHeading}
        liveSpeed={liveSpeed}
        plannedRoute={plannedRoute}
        guidanceRoute={guidanceRoute}
        guidanceSteps={guidanceSteps}
        transport={transport}
        onExpand={onExpand}
        fullscreen={fullscreen}
        height={height}
      />
    );
  }

  return (
    <PlaceholderRouteMap
      route={route}
      playbackIndex={playbackIndex}
      destination={destination}
      origin={origin}
      transport={transport}
      onExpand={onExpand}
      fullscreen={fullscreen}
      height={height}
    />
  );
}

/**
 * Placeholder route renderer.
 *
 * Draws the trip route with react-native-svg (no map SDK / API key required).
 * Tracked legs are solid; untracked legs (GPS gaps) are dashed and amber so
 * they are clearly distinguishable. Before any GPS points exist, the
 * destination pin (and, when known, the origin with a solid planned line)
 * gives the trip a visible schematic route.
 */
function PlaceholderRouteMap({
  route,
  playbackIndex,
  destination,
  origin,
  transport,
  onExpand,
  fullscreen,
  height = 280,
}: RouteMapProps) {
  const colors = useColors();
  // Walking routes are drawn dotted (Google-Maps style); all others stay solid.
  const walking = transport === "WALKING";

  const SIZE = 1000; // SVG viewBox is a 1000x1000 square; container scales it.

  const geometry = useMemo(() => {
    const rawPoints = route?.points ?? [];
    // Every drawn coordinate shares one projector so pins and lines line up.
    const frame: MapLatLng[] = [...rawPoints];
    if (destination) frame.push(destination);
    if (origin) frame.push(origin);
    if (frame.length === 0) return null;

    const project = makeProjector(frame);
    const toCanvas = (p: MapLatLng) => {
      const u = project(p);
      return { x: u.x * SIZE, y: u.y * SIZE };
    };

    const pts = rawPoints.map(toCanvas);
    const segments = (route?.segments ?? []).map((seg) => {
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

    const dest = destination ? toCanvas(destination) : null;
    const orig = origin ? toCanvas(origin) : null;

    // Planned leg: the solid "where you're headed" line, shown only before the
    // trip starts (planned mode, signalled by `origin`). Active and completed
    // trips show the solid traveled route instead of this planned line.
    const planned = dest && orig ? { from: orig, to: dest } : null;

    return { pts, segments, dest, orig, planned };
  }, [route, destination, origin]);

  const gridLines = useMemo(() => {
    const lines: number[] = [];
    for (let i = 1; i < 6; i += 1) lines.push((SIZE / 6) * i);
    return lines;
  }, []);

  const hasPoints = geometry !== null && geometry.pts.length > 0;
  const marker =
    hasPoints &&
    playbackIndex != null &&
    playbackIndex >= 0 &&
    playbackIndex < geometry.pts.length
      ? geometry.pts[playbackIndex]
      : null;

  return (
    <View
      style={[
        fullscreen
          ? styles.containerFull
          : [
              styles.container,
              {
                height,
                borderColor: colors.border,
                borderRadius: colors.radius + 4,
              },
            ],
        { backgroundColor: colors.muted },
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

        {/* Planned (not yet travelled) leg to the destination — solid, so the
            way ahead reads clearly (matches the active guidance line). */}
        {geometry?.planned ? (
          <Line
            x1={geometry.planned.from.x}
            y1={geometry.planned.from.y}
            x2={geometry.planned.to.x}
            y2={geometry.planned.to.y}
            stroke={colors.primary}
            strokeWidth={6}
            strokeLinecap="round"
            strokeDasharray={walking ? "2 16" : undefined}
            opacity={0.9}
          />
        ) : null}

        {hasPoints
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
        {hasPoints && geometry.segments.length === 0 && geometry.pts.length > 1 ? (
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

        {/* Origin (current position) marker — shown before any GPS points. */}
        {!hasPoints && geometry?.orig ? (
          <>
            <Circle
              cx={geometry.orig.x}
              cy={geometry.orig.y}
              r={26}
              fill={colors.primary}
              opacity={0.2}
            />
            <Circle
              cx={geometry.orig.x}
              cy={geometry.orig.y}
              r={13}
              fill={colors.primary}
              stroke="#ffffff"
              strokeWidth={4}
            />
          </>
        ) : null}

        {hasPoints ? (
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

        {/* Destination pin. */}
        {geometry?.dest ? (
          <>
            <Circle
              cx={geometry.dest.x}
              cy={geometry.dest.y}
              r={22}
              fill={colors.destructive}
              opacity={0.18}
            />
            <Circle
              cx={geometry.dest.x}
              cy={geometry.dest.y}
              r={14}
              fill={colors.destructive}
              stroke="#ffffff"
              strokeWidth={4}
            />
            <Circle cx={geometry.dest.x} cy={geometry.dest.y} r={4} fill="#ffffff" />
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

      {!geometry ? (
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

      {onExpand && !fullscreen ? (
        <Pressable
          onPress={onExpand}
          style={[styles.expandPill, { backgroundColor: colors.card, borderColor: colors.border }]}
          hitSlop={8}
        >
          <Feather name="maximize-2" size={13} color={colors.foreground} />
          <Text style={[styles.expandText, { color: colors.foreground }]}>
            Fullscreen
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%", overflow: "hidden", borderWidth: 1 },
  containerFull: { flex: 1, overflow: "hidden" },
  expandPill: {
    position: "absolute",
    bottom: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  expandText: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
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
