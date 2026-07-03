import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import MapView, {
  AnimatedRegion,
  Marker,
  MarkerAnimated,
  Polyline,
  PROVIDER_GOOGLE,
  type LatLng as RNLatLng,
  type Region,
} from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { transportIcon } from "@/src/lib/format";
import { destinationPoint, nearestOnPolyline } from "@/src/lib/location";
import type { DirectionStep, RouteResponse } from "@/src/types";

interface MapLatLng {
  lat: number;
  lng: number;
}

interface GoogleRouteMapProps {
  route: RouteResponse | null;
  /** Index into route.points to highlight (trip playback). */
  playbackIndex?: number;
  /** Trip destination — drawn as a pin so a planned trip shows where it's headed. */
  destination?: MapLatLng | null;
  /** Agent's current position (pre-start), start of the planned-route line. */
  origin?: MapLatLng | null;
  /**
   * True while the trip is ACTIVE. Drives the moving "current position" dot and
   * makes the camera follow it (Google Maps navigation style). Follow works
   * from any known current position — the freshest live fix when available, else
   * the latest polled route point (native background-service mode has no direct
   * live fix, so it relies on the ~5s route poll).
   */
  active?: boolean;
  /**
   * Freshest live GPS fix, when the foreground watch is running. Optional — the
   * moving dot falls back to the latest route point when this is null.
   */
  livePosition?: MapLatLng | null;
  /**
   * Fused device travel heading (degrees, 0–360) from `useNavigationLocation`
   * (GPS course/compass, smoothed). Rotates the live vehicle marker AND the
   * follow camera so the agent points where they're actually going — not where
   * the route line goes. Null falls back to the route travel-direction bearing.
   */
  liveHeading?: number | null;
  /** Ground speed (m/s) of the live fix — reserved for adaptive camera tuning. */
  liveSpeed?: number | null;
  /**
   * The actual road route (decoded Directions polyline) from the agent to the
   * destination, drawn as a solid planned line before the trip starts. When
   * absent, a straight line to the destination is used as a fallback.
   */
  plannedRoute?: MapLatLng[] | null;
  /**
   * The live road route (decoded Directions polyline) from the agent's current
   * position to the destination, drawn as a SOLID guidance line while the trip
   * is ACTIVE (Google-Maps navigation style). When absent, a straight line from
   * the current position to the destination is used as a fallback.
   */
  guidanceRoute?: MapLatLng[] | null;
  /**
   * Selected mode of transport (e.g. FOUR_WHEELER, WALKING). Badges the moving
   * navigation marker with the matching vehicle icon and, for WALKING, draws the
   * planned / guidance route as a dotted line (Google-Maps style).
   */
  transport?: string | null;
  /**
   * Per-step turn maneuvers for the live guidance route (from the Directions
   * proxy). Drives the turn-by-turn banner shown while ACTIVE, announcing the
   * upcoming turn (left / right / slight left / slight right) as the agent
   * nears each crossing so they aren't confused.
   */
  guidanceSteps?: DirectionStep[] | null;
  /**
   * When provided, the map is a tappable preview: tapping it (or the "Fullscreen"
   * pill) calls this to open the immersive full-screen navigation view. Omitted
   * in the full-screen view itself so tapping the map there does nothing.
   */
  onExpand?: () => void;
  /**
   * True when rendered inside the full-screen navigation modal: the map fills its
   * parent (no fixed height / border), the camera tilts for an immersive nav
   * view, and the on-map overlays are offset to clear the safe-area chrome.
   */
  fullscreen?: boolean;
  height?: number;
}

function toCoord(p: MapLatLng): RNLatLng {
  return { latitude: p.lat, longitude: p.lng };
}

function isUntracked(type: string): boolean {
  return /untrack|gap/i.test(type);
}

const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;

// Great-circle distance in metres (haversine) — used to pick a stable
// look-ahead point for the navigation heading.
function metersBetween(a: RNLatLng, b: RNLatLng): number {
  const R = 6371000;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Initial compass bearing (degrees, 0–360, clockwise from north) from a → b.
function bearingBetween(a: RNLatLng, b: RNLatLng): number {
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

// The first route coordinate meaningfully ahead of `from` (>= ~20m), so the
// travel-direction heading doesn't jitter on near-identical polyline points.
function lookAhead(from: RNLatLng, coords: RNLatLng[]): RNLatLng | null {
  for (const c of coords) {
    if (metersBetween(from, c) >= 20) return c;
  }
  return coords.length > 0 ? coords[coords.length - 1] : null;
}

// How close (metres) the agent may be to the drawn guidance line for the marker
// to snap onto it (hiding GPS jitter). Beyond this the raw fix is shown so a
// genuine deviation still reads as off-route and can trigger a reroute.
const SNAP_M = 20;

interface NavCameraConfig {
  zoom: number;
  pitch: number;
  lookAheadM: number;
  duration: number;
}

// Per-transport navigation camera tuning (Google-Maps style). Higher zoom = more
// zoomed in. Walking gets a tight, gentle, near-top-down follow; fast road
// transport pulls back and looks further ahead so the road ahead is visible.
function navCameraConfig(transport?: string | null): NavCameraConfig {
  switch (transport) {
    case "WALKING":
      return { zoom: 18.5, pitch: 45, lookAheadM: 26, duration: 1100 };
    case "TWO_WHEELER":
    case "THREE_WHEELER":
      return { zoom: 18, pitch: 55, lookAheadM: 65, duration: 850 };
    case "BUS":
    case "METRO":
    case "FOUR_WHEELER":
    default:
      return { zoom: 17.4, pitch: 58, lookAheadM: 110, duration: 800 };
  }
}

// Feather icon for a Google Directions maneuver string ("turn-slight-left",
// "roundabout-right", "uturn-left", …). Empty/unknown → continue straight.
function maneuverIcon(m: string): keyof typeof Feather.glyphMap {
  if (m.includes("uturn")) return "rotate-ccw";
  if (m.includes("roundabout") || m.includes("rotary")) return "rotate-cw";
  if (m.includes("arrive")) return "map-pin";
  const slight = m.includes("slight");
  if (m.includes("left")) return slight ? "arrow-up-left" : "corner-up-left";
  if (m.includes("right")) return slight ? "arrow-up-right" : "corner-up-right";
  return "arrow-up"; // straight / merge / ramp / depart / continue
}

// Short human label for a maneuver, used when Google gives no instruction text.
function maneuverLabel(m: string): string {
  if (m.includes("uturn")) return "Make a U-turn";
  if (m.includes("arrive")) return "Arrive at destination";
  if (m.includes("roundabout") || m.includes("rotary")) return "Enter the roundabout";
  const slight = m.includes("slight");
  const sharp = m.includes("sharp");
  if (m.includes("left")) {
    return slight ? "Slight left" : sharp ? "Sharp left" : "Turn left";
  }
  if (m.includes("right")) {
    return slight ? "Slight right" : sharp ? "Sharp right" : "Turn right";
  }
  return "Continue straight";
}

// Distance-to-turn, rounded Google-Maps style (nearest 10 m, or km past 1 km).
function formatTurnDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.max(0, Math.round(meters / 10) * 10)} m`;
}

// A region that frames every supplied coordinate with a little padding.
function regionFor(coords: RNLatLng[]): Region | null {
  if (coords.length === 0) return null;
  let minLat = coords[0].latitude;
  let maxLat = coords[0].latitude;
  let minLng = coords[0].longitude;
  let maxLng = coords[0].longitude;
  for (const c of coords) {
    minLat = Math.min(minLat, c.latitude);
    maxLat = Math.max(maxLat, c.latitude);
    minLng = Math.min(minLng, c.longitude);
    maxLng = Math.max(maxLng, c.longitude);
  }
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max((maxLat - minLat) * 1.5, 0.01),
    longitudeDelta: Math.max((maxLng - minLng) * 1.5, 0.01),
  };
}

// Centre of India — a sensible neutral fallback when nothing is known yet.
const FALLBACK_REGION: Region = {
  latitude: 20.5937,
  longitude: 78.9629,
  latitudeDelta: 20,
  longitudeDelta: 20,
};

/**
 * Native route renderer backed by `react-native-maps` (Google provider).
 *
 * Renders a real, interactive map on the device: the traveled path (tracked
 * solid / untracked dashed), the planned road route to the destination, start
 * and destination pins, and a live "current position" dot. During an active
 * trip the camera follows the live position; otherwise the map frames the whole
 * route.
 *
 * Native only — `react-native-maps` has no web build, so the web preview uses
 * the SVG placeholder (see RouteMap and GoogleRouteMap.web.tsx).
 */
export function GoogleRouteMap({
  route,
  playbackIndex,
  destination,
  origin,
  active,
  livePosition,
  liveHeading,
  plannedRoute,
  guidanceRoute,
  guidanceSteps,
  transport,
  onExpand,
  fullscreen = false,
  height = 280,
}: GoogleRouteMapProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  // Walking routes render as a dotted line (Google-Maps style); every other
  // mode stays solid. The moving marker is badged with the chosen vehicle icon.
  const walking = transport === "WALKING";
  const transportIconName = transportIcon(
    transport ?? "",
  ) as keyof typeof MaterialCommunityIcons.glyphMap;
  const WALK_DASH = [2, 12];
  const mapRef = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  // While the trip is active the camera follows the current position. If the
  // user pans the map by hand we pause that follow and surface a "Re-centre"
  // button (Google-Maps style) until they tap it.
  const [followPaused, setFollowPaused] = useState(false);
  // Custom markers must render their view before we can freeze redraws. Kept
  // briefly enabled again whenever the marker representation changes (see the
  // effect keyed on `showArrow` below) so the arrow/dot swap never renders blank.
  const [tracksView, setTracksView] = useState(true);

  const points = useMemo(() => route?.points ?? [], [route]);
  const pointCoords = useMemo(() => points.map(toCoord), [points]);

  const segments = useMemo(() => route?.segments ?? [], [route]);
  const trackedSegs = useMemo(
    () =>
      segments
        .filter((s) => !isUntracked(s.type))
        .map((s) => [toCoord(s.start), toCoord(s.end)]),
    [segments],
  );
  const untrackedSegs = useMemo(
    () =>
      segments
        .filter((s) => isUntracked(s.type))
        .map((s) => [toCoord(s.start), toCoord(s.end)]),
    [segments],
  );

  // Planned route: the dashed "where you're headed" line, shown only before the
  // trip starts (planned mode, signalled by `origin`). The real road polyline is
  // used when available, else a straight line from the origin to the pin. Active
  // and completed trips never draw this dashed line — they show the solid
  // traveled route instead.
  const plannedCoords = useMemo(() => {
    if (plannedRoute && plannedRoute.length > 1) return plannedRoute.map(toCoord);
    if (origin && destination) return [toCoord(origin), toCoord(destination)];
    return [];
  }, [plannedRoute, origin, destination]);

  // Current position marker: freshest live fix, else the playback index, else
  // the last recorded point.
  const currentCoord = useMemo<RNLatLng | null>(() => {
    if (livePosition) return toCoord(livePosition);
    if (
      playbackIndex != null &&
      playbackIndex >= 0 &&
      playbackIndex < pointCoords.length
    ) {
      return pointCoords[playbackIndex];
    }
    if (pointCoords.length > 0) return pointCoords[pointCoords.length - 1];
    return null;
  }, [livePosition, playbackIndex, pointCoords]);

  // Displayed marker/camera coordinate: while ACTIVE, snap the raw fix onto the
  // drawn guidance line when it's close (< SNAP_M) so the vehicle rides the road
  // instead of jittering beside it (Google-Maps style). A genuine deviation
  // (beyond SNAP_M) stays unsnapped so the reroute logic can react.
  const displayCoord = useMemo<RNLatLng | null>(() => {
    if (!currentCoord) return null;
    if (active === true && guidanceRoute && guidanceRoute.length >= 2) {
      const snapped = nearestOnPolyline(
        { lat: currentCoord.latitude, lng: currentCoord.longitude },
        guidanceRoute,
        SNAP_M,
      );
      if (snapped) return { latitude: snapped.lat, longitude: snapped.lng };
    }
    return currentCoord;
  }, [currentCoord, active, guidanceRoute]);

  // Smoothly-animated coordinate for the current-position marker so it glides
  // between GPS fixes instead of teleporting (Google-Maps style). The first
  // known position seeds it without animation; subsequent updates ease over
  // ~900ms, roughly matching the ~5s fix / route-poll cadence.
  const animatedRegion = useRef(
    new AnimatedRegion({
      latitude: 0,
      longitude: 0,
      latitudeDelta: 0,
      longitudeDelta: 0,
    }),
  ).current;
  const regionSeeded = useRef(false);
  useEffect(() => {
    if (!displayCoord) {
      regionSeeded.current = false;
      return;
    }
    const next = {
      latitude: displayCoord.latitude,
      longitude: displayCoord.longitude,
      latitudeDelta: 0,
      longitudeDelta: 0,
    };
    if (!regionSeeded.current) {
      animatedRegion.setValue(next);
      regionSeeded.current = true;
      return;
    }
    // react-native-maps' AnimatedRegion.timing accepts the target coordinate
    // fields directly, but its types wrongly also demand Animated's `toValue`.
    animatedRegion
      .timing({ ...next, duration: 900, useNativeDriver: false } as never)
      .start();
  }, [animatedRegion, displayCoord]);

  // Live guidance line (solid) from the current position to the destination,
  // shown only while the trip is ACTIVE. Uses the real road polyline when
  // available, else a straight line from the current position to the pin.
  const guidanceCoords = useMemo<RNLatLng[]>(() => {
    if (active !== true) return [];
    if (guidanceRoute && guidanceRoute.length > 1) return guidanceRoute.map(toCoord);
    if (currentCoord && destination) return [currentCoord, toCoord(destination)];
    return [];
  }, [active, guidanceRoute, currentCoord, destination]);

  // Travel-direction heading (degrees from north) while active: prefer the
  // road route ahead (where to go next, Google-Maps style), else point straight
  // at the destination. Drives both the map orientation and the arrow marker.
  const headingDeg = useMemo<number | null>(() => {
    if (active !== true || !currentCoord) return null;
    if (guidanceCoords.length >= 2) {
      const ahead = lookAhead(currentCoord, guidanceCoords);
      if (ahead && metersBetween(currentCoord, ahead) >= 1) {
        return bearingBetween(currentCoord, ahead);
      }
    }
    if (destination) {
      const dest = toCoord(destination);
      if (metersBetween(currentCoord, dest) >= 1) {
        return bearingBetween(currentCoord, dest);
      }
    }
    return null;
  }, [active, currentCoord, guidanceCoords, destination]);

  // Upcoming turn (turn-by-turn banner) while ACTIVE. The guidance route is
  // re-fetched from ~the current position, so its first step is the leg the
  // agent is on and that step's end is the next crossing; the following step
  // describes the maneuver there. With one step left it's the final approach.
  // Distance-to-turn is measured live from the current position so it counts
  // down smoothly as the agent nears the crossing.
  const nextManeuver = useMemo(() => {
    if (active !== true || !currentCoord) return null;
    const steps = guidanceSteps ?? [];
    if (steps.length === 0) return null;

    if (steps.length >= 2) {
      const turnPoint = { latitude: steps[0].end_lat, longitude: steps[0].end_lng };
      const next = steps[1];
      return {
        maneuver: next.maneuver || "straight",
        instruction: next.instruction || maneuverLabel(next.maneuver),
        distanceMeters: metersBetween(currentCoord, turnPoint),
      };
    }

    const only = steps[0];
    const dest = { latitude: only.end_lat, longitude: only.end_lng };
    return {
      maneuver: "arrive",
      instruction: only.instruction || "Arrive at destination",
      distanceMeters: metersBetween(currentCoord, dest),
    };
  }, [active, currentCoord, guidanceSteps]);

  // Turn markers: a small maneuver arrow (left / right / U-turn / roundabout)
  // pinned at each real turning point along the live guidance route, so the
  // agent can see the shape of the upcoming turns on the map itself (Google-
  // Maps style). Only meaningful turns are shown — straight / continue / merge
  // and the depart / arrive endpoints are omitted to avoid clutter.
  const turnMarkers = useMemo(() => {
    if (active !== true) return [];
    const steps = guidanceSteps ?? [];
    const out: { key: string; coord: RNLatLng; maneuver: string }[] = [];
    for (let i = 1; i < steps.length; i += 1) {
      const m = steps[i].maneuver || "";
      if (!/left|right|uturn|roundabout|rotary/i.test(m)) continue;
      out.push({
        key: `turn-${i}`,
        coord: { latitude: steps[i].start_lat, longitude: steps[i].start_lng },
        maneuver: m,
      });
    }
    return out;
  }, [active, guidanceSteps]);
  const turnKey = turnMarkers.map((t) => `${t.key}:${t.maneuver}`).join("|");

  // Navigation heading: the DEVICE travel direction (GPS course / compass, fused
  // + smoothed in useNavigationLocation), NOT the route polyline — so the vehicle
  // points where the agent is actually going, even off-route. The route
  // travel-direction bearing (headingDeg) is only a fallback for the moment
  // before the first live heading arrives (e.g. stationary at the start).
  const navHeading = active === true ? (liveHeading ?? headingDeg) : null;

  // Rotation for the navigation marker. This is the SAME bearing the camera
  // uses, so on the `flat` marker the vehicle stays upright / forward on screen
  // while following (true Google-Maps navigation), regardless of how the phone
  // is physically held.
  const markerRotation = navHeading;

  // The current-position marker shows a directional arrow while actively
  // navigating (known heading); otherwise a plain dot. Briefly re-enable marker
  // view tracking whenever this representation flips so it re-renders on Android.
  const showArrow = markerRotation != null;
  useEffect(() => {
    setTracksView(true);
    const t = setTimeout(() => setTracksView(false), 1000);
    return () => clearTimeout(t);
  }, [showArrow, turnKey]);

  // Whether the map is able to follow the current position (active trip with a
  // known position). Actual following also requires the user not to have paused
  // it by panning the map by hand.
  const canFollow = active === true && currentCoord != null;
  const following = canFollow && !followPaused;

  // Reset the manual-pan pause whenever the trip stops being followable, so a
  // stale "Re-centre" button never lingers on a completed/planned trip.
  useEffect(() => {
    if (!canFollow && followPaused) setFollowPaused(false);
  }, [canFollow, followPaused]);

  // Coordinates the map should frame when not following the live position.
  const fitCoords = useMemo(() => {
    const cs = [...pointCoords, ...plannedCoords];
    if (destination) cs.push(toCoord(destination));
    if (origin) cs.push(toCoord(origin));
    return cs;
  }, [pointCoords, plannedCoords, destination, origin]);

  const initialRegion = useMemo(
    () => regionFor(fitCoords) ?? (currentCoord ? null : FALLBACK_REGION),
    // Compute once for the initial mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const fitKey = fitCoords
    .map((c) => `${c.latitude.toFixed(4)},${c.longitude.toFixed(4)}`)
    .join("|");

  // Frame the whole planned/traveled route whenever it changes and we are not
  // in active-follow mode. While a trip is followable we never auto-fit — the
  // camera either follows the current position or stays where the user panned.
  useEffect(() => {
    if (!ready || canFollow) return;
    if (fitCoords.length >= 2) {
      mapRef.current?.fitToCoordinates(fitCoords, {
        edgePadding: { top: 64, right: 64, bottom: 64, left: 64 },
        animated: true,
      });
    } else if (fitCoords.length === 1) {
      mapRef.current?.animateCamera({ center: fitCoords[0], zoom: 15 });
    }
  }, [ready, canFollow, fitKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Per-transport navigation camera tuning, memoised so the follow effect and
  // re-centre share one definition and don't re-fire every render.
  const cfg = useMemo(() => navCameraConfig(transport), [transport]);

  // Build the follow camera for a base position + travel heading: a look-ahead
  // centre offset ahead of the agent (so the marker sits in the lower third,
  // Google-Maps style), a per-transport zoom, and a tilted pitch for a
  // perspective "driver's" view. Fullscreen nudges the pitch up and looks
  // further ahead for immersion.
  const navCamera = useCallback(
    (
      base: RNLatLng,
      heading: number | null,
    ): Parameters<MapView["animateCamera"]>[0] => {
      const pitch = fullscreen ? Math.min(60, cfg.pitch + 5) : cfg.pitch;
      const lookAheadM = fullscreen ? cfg.lookAheadM : cfg.lookAheadM * 0.55;
      let center: RNLatLng = base;
      if (heading != null) {
        const p = destinationPoint(
          { lat: base.latitude, lng: base.longitude },
          heading,
          lookAheadM,
        );
        center = { latitude: p.lat, longitude: p.lng };
      }
      const cam: Parameters<MapView["animateCamera"]>[0] = {
        center,
        zoom: cfg.zoom,
        pitch,
      };
      if (heading != null) cam.heading = heading;
      return cam;
    },
    [cfg, fullscreen],
  );

  // Follow the live position (navigation style) while tracking is active: keep
  // re-centring on the agent (via the snapped display coordinate) with the
  // travel direction pointing up. The animation duration is per-transport so a
  // walking follow eases more gently than a fast drive.
  const followLat = following ? displayCoord?.latitude : undefined;
  const followLng = following ? displayCoord?.longitude : undefined;
  const camHeading = following ? (navHeading ?? undefined) : undefined;
  useEffect(() => {
    if (!ready || !following || followLat == null || followLng == null) return;
    mapRef.current?.animateCamera(
      navCamera({ latitude: followLat, longitude: followLng }, camHeading ?? null),
      { duration: cfg.duration },
    );
  }, [ready, following, followLat, followLng, camHeading, navCamera, cfg.duration]);

  const showCurrent =
    currentCoord != null && (active === true || pointCoords.length > 0);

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
      <MapView
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion ?? FALLBACK_REGION}
        onMapReady={() => setReady(true)}
        onPanDrag={() => {
          // A hand-pan pauses camera follow (Google-Maps style). Only relevant
          // while a trip is followable.
          if (canFollow) setFollowPaused(true);
        }}
        onPress={() => {
          // Tapping the inline preview opens the full-screen navigation view.
          if (onExpand && !fullscreen) onExpand();
        }}
        showsUserLocation={false}
        showsMyLocationButton={false}
        toolbarEnabled={false}
        loadingEnabled
        loadingBackgroundColor={colors.muted}
      >
        {/* Planned route to the destination (solid) — before the trip starts.
            Drawn solid (like the active guidance line) so the way ahead is clear. */}
        {plannedCoords.length >= 2 ? (
          <Polyline
            coordinates={plannedCoords}
            strokeColor={colors.primary}
            strokeWidth={6}
            lineDashPattern={walking ? WALK_DASH : undefined}
          />
        ) : null}

        {/* Live guidance route to the destination (solid) — while active. */}
        {guidanceCoords.length >= 2 ? (
          <Polyline
            coordinates={guidanceCoords}
            strokeColor={colors.primary}
            strokeWidth={6}
            zIndex={2}
            lineDashPattern={walking ? WALK_DASH : undefined}
          />
        ) : null}

        {/* Traveled path — tracked (solid) and untracked (dashed amber) legs. */}
        {trackedSegs.map((seg, i) => (
          <Polyline
            key={`t${i}`}
            coordinates={seg}
            strokeColor={colors.tracked}
            strokeWidth={5}
          />
        ))}
        {untrackedSegs.map((seg, i) => (
          <Polyline
            key={`u${i}`}
            coordinates={seg}
            strokeColor={colors.untracked}
            strokeWidth={4}
            lineDashPattern={[8, 8]}
          />
        ))}

        {/* Before segments exist, connect raw points so a nascent trip shows. */}
        {trackedSegs.length === 0 &&
        untrackedSegs.length === 0 &&
        pointCoords.length > 1 ? (
          <Polyline
            coordinates={pointCoords}
            strokeColor={colors.tracked}
            strokeWidth={5}
          />
        ) : null}

        {/* Start pin (once a trip has GPS points). */}
        {pointCoords.length > 0 ? (
          <Marker
            coordinate={pointCoords[0]}
            pinColor={colors.success}
            title="Start"
          />
        ) : null}

        {/* Origin ("You") pin before the trip has any points. */}
        {origin && pointCoords.length === 0 ? (
          <Marker
            coordinate={toCoord(origin)}
            pinColor={colors.primary}
            title="You"
          />
        ) : null}

        {/* Destination pin. */}
        {destination ? (
          <Marker
            coordinate={toCoord(destination)}
            pinColor={colors.destructive}
            title="Destination"
          />
        ) : null}

        {/* Live / current position marker. While active with a known heading it's
            a rotating navigation arrow (Google-Maps style) pointing where to go;
            otherwise a plain position dot (planned origin / completed playback). */}
        {showCurrent && currentCoord ? (
          showArrow ? (
            <MarkerAnimated
              coordinate={animatedRegion as never}
              anchor={{ x: 0.5, y: 0.5 }}
              flat
              rotation={markerRotation ?? 0}
              tracksViewChanges={tracksView}
              zIndex={6}
            >
              <View style={styles.navMarker}>
                {/* Translucent directional beam behind the chevron (Google-Maps
                    navigation style) — points the way the marker is facing. */}
                <View
                  style={[styles.navBeam, { borderBottomColor: colors.primary }]}
                />
                <View style={[styles.navArrow, { backgroundColor: colors.primary }]}>
                  <MaterialCommunityIcons
                    name={transportIconName}
                    size={20}
                    color={colors.primaryForeground}
                  />
                </View>
              </View>
            </MarkerAnimated>
          ) : (
            <MarkerAnimated
              coordinate={animatedRegion as never}
              anchor={{ x: 0.5, y: 0.5 }}
              flat
              tracksViewChanges={tracksView}
              zIndex={5}
            >
              <View style={[styles.liveOuter, { borderColor: colors.primary }]}>
                <View style={[styles.liveInner, { backgroundColor: colors.primary }]} />
              </View>
            </MarkerAnimated>
          )
        ) : null}

        {/* Per-turn maneuver arrows pinned at each turning point along the live
            guidance route (Google-Maps style). */}
        {turnMarkers.map((t) => (
          <Marker
            key={t.key}
            coordinate={t.coord}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={tracksView}
            zIndex={4}
          >
            <View style={[styles.turnBadge, { borderColor: colors.primary }]}>
              <Feather
                name={maneuverIcon(t.maneuver)}
                size={15}
                color={colors.primary}
              />
            </View>
          </Marker>
        ))}
      </MapView>

      {/* Turn-by-turn banner — the upcoming maneuver (left / right / slight
          left / slight right / straight) with a live distance-to-turn, shown
          while actively navigating so the agent isn't confused at a crossing. */}
      {nextManeuver ? (
        <View
          style={[
            styles.maneuverBanner,
            { backgroundColor: colors.primary },
            fullscreen ? { top: insets.top + 60 } : null,
          ]}
          pointerEvents="none"
        >
          <Feather
            name={maneuverIcon(nextManeuver.maneuver)}
            size={26}
            color={colors.primaryForeground}
          />
          <View style={styles.maneuverText}>
            <Text style={[styles.maneuverDistance, { color: colors.primaryForeground }]}>
              {formatTurnDistance(nextManeuver.distanceMeters)}
            </Text>
            <Text
              style={[styles.maneuverInstruction, { color: colors.primaryForeground }]}
              numberOfLines={2}
            >
              {nextManeuver.instruction}
            </Text>
          </View>
        </View>
      ) : null}

      {nextManeuver ? null : (
        <View
          style={[
            styles.providerTag,
            { backgroundColor: colors.card, borderColor: colors.border },
            fullscreen ? { top: insets.top + 60 } : null,
          ]}
          pointerEvents="none"
        >
          <Feather name="map" size={12} color={colors.mutedForeground} />
          <Text style={[styles.providerText, { color: colors.mutedForeground }]}>
            {following ? "Live" : "Map"}
          </Text>
        </View>
      )}

      {/* Re-centre button — shown when the user has panned away from the live
          position during an active trip (Google-Maps style). */}
      {canFollow && followPaused ? (
        <Pressable
          onPress={() => {
            setFollowPaused(false);
            if (displayCoord) {
              // Re-use the shared follow camera (per-transport look-ahead / zoom
              // / tilt) so re-centring lands exactly where the follow would.
              mapRef.current?.animateCamera(navCamera(displayCoord, navHeading), {
                duration: 500,
              });
            }
          }}
          style={[
            styles.recenterBtn,
            { backgroundColor: colors.primary },
            // In fullscreen the bottom is occupied by the screen's dynamic nav
            // panel, so anchor the re-centre pill just below the top banner
            // instead — never overlapping (and hiding) the panel's controls.
            fullscreen ? { top: insets.top + 132, bottom: undefined } : null,
          ]}
          hitSlop={8}
        >
          <Feather name="navigation" size={14} color={colors.primaryForeground} />
          <Text style={[styles.recenterText, { color: colors.primaryForeground }]}>
            Re-centre
          </Text>
        </Pressable>
      ) : null}

      {/* Fullscreen affordance — tap to open the immersive navigation view. */}
      {onExpand && !fullscreen ? (
        <Pressable
          onPress={onExpand}
          style={[
            styles.expandPill,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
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
  navMarker: {
    width: 72,
    height: 72,
    alignItems: "center",
    justifyContent: "center",
  },
  navBeam: {
    position: "absolute",
    top: 6,
    width: 0,
    height: 0,
    borderLeftWidth: 17,
    borderRightWidth: 17,
    borderBottomWidth: 30,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    opacity: 0.3,
  },
  turnBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 2,
    elevation: 3,
  },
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
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  expandText: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
  liveOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 3,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  liveInner: { width: 10, height: 10, borderRadius: 5 },
  navArrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 3,
    borderColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 4,
  },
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
  maneuverBanner: {
    position: "absolute",
    top: 10,
    left: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  maneuverText: { flex: 1 },
  maneuverDistance: { fontFamily: "Inter_700Bold", fontSize: 18 },
  maneuverInstruction: { fontFamily: "Inter_500Medium", fontSize: 13, lineHeight: 17 },
  recenterBtn: {
    position: "absolute",
    bottom: 14,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  recenterText: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
});
