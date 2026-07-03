import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { ApiError } from "@/src/api/client";
import { RouteMap } from "@/src/components/RouteMap";
import { Badge } from "@/src/components/ui/Badge";
import { Button } from "@/src/components/ui/Button";
import { Card } from "@/src/components/ui/Card";
import { LoadingScreen } from "@/src/components/ui/LoadingScreen";
import {
  useDirections,
  useEndTrip,
  useStartTrip,
  useTrip,
  useTripRoute,
} from "@/src/hooks/queries";
import { useNavigationLocation } from "@/src/hooks/useNavigationLocation";
import { useTripTracking } from "@/src/hooks/useTripTracking";
import { showAlert, showConfirm } from "@/src/lib/alert";
import {
  TRIP_STATUS_META,
  formatDistanceKm,
  formatDateTime,
  formatTime,
  transportLabel,
  transportTravelMode,
} from "@/src/lib/format";
import {
  distanceToPolylineMeters,
  getCurrentLocationOrNull,
  type LatLng,
} from "@/src/lib/location";

// How far (metres) the agent may drift from the drawn route before we fetch a
// fresh one. Comfortably above GPS jitter so we only reroute on real deviation.
const OFF_ROUTE_METERS = 60;

function MetaItem({ label, value }: { label: string; value: string }) {
  const colors = useColors();
  return (
    <View style={styles.metaItem}>
      <Text style={[styles.metaLabel, { color: colors.mutedForeground }]}>
        {label}
      </Text>
      <Text style={[styles.metaValue, { color: colors.foreground }]}>
        {value}
      </Text>
    </View>
  );
}

export default function TripDetailScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const tripId = id ?? "";

  const trip = useTrip(tripId, { refetchInterval: 0 });
  const isActive = trip.data?.status === "ACTIVE";

  // Poll the route while tracking so the live path grows on screen (~5s).
  const route = useTripRoute(tripId, {
    refetchInterval: isActive ? 5000 : 0,
  });

  const startTrip = useStartTrip(tripId);
  const endTrip = useEndTrip(tripId);
  const [busy, setBusy] = useState(false);
  // Full-screen (Google-Maps-style) navigation view, opened by tapping the map.
  const [navFull, setNavFull] = useState(false);

  const tracking = useTripTracking({
    tripId,
    status: trip.data?.status,
    onError: useCallback((message: string) => {
      showAlert("Tracking", message);
    }, []),
  });

  // Display-only foreground navigation watch (native-only): a high-frequency,
  // filtered/smoothed position + fused device heading that drives the moving
  // marker + camera for a Google-Maps feel. It sends NO pings — the durable
  // tracking pipeline above is untouched. On device the background service posts
  // pings out-of-process, so `tracking.position` is usually null; this fills the
  // gap while the screen is open and ACTIVE.
  const nav = useNavigationLocation(!!isActive);
  // Freshest known position: the foreground nav fix, else the last recorded GPS
  // point (durable pings), else null.
  const navPosition = isActive ? (nav.position ?? tracking.position) : null;

  // Pre-start schematic route: best-effort current position so a planned trip
  // can show "you → destination" before any GPS points exist.
  const isPlanned = trip.data?.status === "CREATED";
  const [origin, setOrigin] = useState<LatLng | null>(null);
  useEffect(() => {
    if (!isPlanned) return;
    let cancelled = false;
    void getCurrentLocationOrNull().then((loc) => {
      if (!cancelled && loc) setOrigin(loc);
    });
    return () => {
      cancelled = true;
    };
  }, [isPlanned]);

  // Trip destination coordinates (when known).
  const destinationCoord =
    trip.data?.destination_lat != null && trip.data?.destination_lng != null
      ? { lat: trip.data.destination_lat, lng: trip.data.destination_lng }
      : null;

  // Real road route + distance/ETA to the destination, for the pre-start view.
  // Mode mirrors Google Maps (walking / transit / driving) per transport.
  const travelMode = transportTravelMode(trip.data?.mode_of_transport ?? "");
  const directions = useDirections(
    isPlanned ? origin : null,
    isPlanned ? destinationCoord : null,
    travelMode,
    isPlanned,
  );

  // Playback (for completed trips).
  const points = route.data?.points ?? [];

  // Live guidance route while ACTIVE. Rather than recomputing the road route on
  // every position update (API spam + a jittery line), we anchor it at a
  // "reroute origin" that only changes when the trip starts or when the agent
  // drifts far enough off the drawn route (see the off-route effect below). The
  // freshest known position is the live fix, else the latest recorded GPS point
  // (on device the background service posts pings out-of-process, so the live
  // fix is often null and we rely on the recorded point).
  const guideAnchor = navPosition ?? points[points.length - 1] ?? null;
  const guideAnchorLat = guideAnchor?.lat ?? null;
  const guideAnchorLng = guideAnchor?.lng ?? null;
  const [rerouteOrigin, setRerouteOrigin] = useState<LatLng | null>(null);

  // Drop the anchor whenever the trip stops being active.
  useEffect(() => {
    if (!isActive) setRerouteOrigin(null);
  }, [isActive]);

  // Seed the anchor with the first known position once active.
  useEffect(() => {
    if (isActive && !rerouteOrigin && guideAnchorLat != null && guideAnchorLng != null) {
      setRerouteOrigin({ lat: guideAnchorLat, lng: guideAnchorLng });
    }
  }, [isActive, rerouteOrigin, guideAnchorLat, guideAnchorLng]);

  const guidance = useDirections(
    isActive ? rerouteOrigin : null,
    isActive ? destinationCoord : null,
    travelMode,
    isActive,
  );

  // Off-route detection: if the freshest known position drifts more than
  // OFF_ROUTE_METERS from the drawn route, snap the anchor to it so a fresh road
  // route is fetched (Google-Maps-style rerouting). Since the new route starts
  // exactly at that position, the deviation drops back to ~0 — no oscillation.
  useEffect(() => {
    if (!isActive || guideAnchorLat == null || guideAnchorLng == null) return;
    const path = guidance.data?.points;
    if (!path || path.length < 2) return;
    const pos = { lat: guideAnchorLat, lng: guideAnchorLng };
    if (distanceToPolylineMeters(pos, path) > OFF_ROUTE_METERS) {
      setRerouteOrigin(pos);
    }
  }, [isActive, guideAnchorLat, guideAnchorLng, guidance.data]);
  const [playIndex, setPlayIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const playRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isCompleted = trip.data?.status === "COMPLETED";

  useEffect(() => {
    if (!playing) return;
    if (points.length < 2) {
      setPlaying(false);
      return;
    }
    playRef.current = setInterval(() => {
      setPlayIndex((i) => {
        if (i >= points.length - 1) {
          setPlaying(false);
          return points.length - 1;
        }
        return i + 1;
      });
    }, 700);
    return () => {
      if (playRef.current) clearInterval(playRef.current);
    };
  }, [playing, points.length]);

  const playbackIndex = isCompleted
    ? playIndex
    : isActive && points.length > 0
      ? points.length - 1
      : undefined;

  async function handleStart() {
    setBusy(true);
    try {
      // Best-effort: starting must work even where GPS is unavailable (web
      // preview, no fix yet) — the backend accepts null coordinates.
      const loc = await getCurrentLocationOrNull();
      await startTrip.mutateAsync(loc ?? { lat: null, lng: null });
      await Promise.all([trip.refetch(), route.refetch()]);
    } catch (err) {
      showAlert(
        "Couldn't start trip",
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  function handleEnd() {
    showConfirm("End trip", "Mark this trip as completed?", {
      confirmText: "End trip",
      destructive: true,
      onConfirm: () => {
        void (async () => {
          setBusy(true);
          try {
            const loc = await getCurrentLocationOrNull();
            await endTrip.mutateAsync(loc ?? { lat: null, lng: null });
            await Promise.all([trip.refetch(), route.refetch()]);
          } catch (err) {
            showAlert(
              "Couldn't end trip",
              err instanceof ApiError || err instanceof Error
                ? err.message
                : "Please try again.",
            );
          } finally {
            setBusy(false);
          }
        })();
      },
    });
  }

  if (trip.isLoading || !trip.data) {
    if (trip.isError) {
      return (
        <View style={[styles.flex, styles.center, { backgroundColor: colors.background }]}>
          <Text style={{ color: colors.mutedForeground }}>
            Couldn't load this trip.
          </Text>
          <Button label="Go back" variant="ghost" onPress={() => router.back()} fullWidth={false} />
        </View>
      );
    }
    return <LoadingScreen message="Loading trip…" />;
  }

  const data = trip.data;
  const meta = TRIP_STATUS_META[data.status];
  const routeData = route.data ?? null;

  // Planned "distance to cover": before the trip starts the backend can't
  // compute it (no start fix / pings yet), so use the same Google directions
  // that power the pre-start "Route distance" card (device → destination).
  // Once started, the backend's planned_distance_km (start → destination) wins.
  const distanceToCoverKm =
    isPlanned && directions.data
      ? directions.data.distance_meters / 1000
      : (routeData?.planned_distance_km ?? null);

  // Live position drives the moving map dot + camera follow while active. Prefer
  // the foreground nav fix (smooth, high-frequency), fall back to the recorded
  // GPS point. The fused device heading rotates the marker + follow camera.
  const livePosition = navPosition;
  const liveHeading = isActive ? nav.heading : null;
  const liveSpeed = isActive ? nav.speed : null;
  // The actual road route to draw before the trip starts.
  const plannedRoute = isPlanned ? (directions.data?.points ?? null) : null;
  // The live road route to the destination, drawn solid while active.
  const guidanceRoute = isActive ? (guidance.data?.points ?? null) : null;
  // Per-step turn maneuvers for the live turn-by-turn banner while active.
  const guidanceSteps = isActive ? (guidance.data?.steps ?? null) : null;

  // Live progress while ACTIVE: remaining distance/ETA come from the guidance
  // route (current position → destination); "covered" is the distance already
  // travelled (backend). Progress is covered / (covered + remaining).
  const remainingMeters = isActive ? (guidance.data?.distance_meters ?? null) : null;
  const coveredMeters = routeData ? routeData.total_distance_km * 1000 : 0;
  const progressPct =
    remainingMeters != null && coveredMeters + remainingMeters > 0
      ? Math.max(0, Math.min(100, (coveredMeters / (coveredMeters + remainingMeters)) * 100))
      : 0;

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.topTitle, { color: colors.foreground }]} numberOfLines={1}>
          Trip details
        </Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.titleRow}>
          <Text style={[styles.destination, { color: colors.foreground }]}>
            {data.destination_text}
          </Text>
          <Badge label={meta.label} tone={meta.tone} />
        </View>

        {isActive ? (
          <View style={[styles.liveBar, { backgroundColor: colors.accent }]}>
            <View style={[styles.dot, { backgroundColor: colors.primary }]} />
            <Text style={[styles.liveText, { color: colors.accentForeground }]}>
              {tracking.tracking
                ? `Tracking live · ${routeData?.point_count ?? 0} points · ${
                    tracking.background
                      ? "keeps running in the background"
                      : "keep this screen open"
                  }`
                : "Starting location tracking…"}
            </Text>
          </View>
        ) : null}

        <RouteMap
          route={routeData}
          playbackIndex={playbackIndex}
          destination={destinationCoord}
          origin={isPlanned ? origin : null}
          active={isActive}
          livePosition={livePosition}
          liveHeading={liveHeading}
          liveSpeed={liveSpeed}
          plannedRoute={plannedRoute}
          guidanceRoute={guidanceRoute}
          guidanceSteps={guidanceSteps}
          transport={trip.data?.mode_of_transport}
          onExpand={() => setNavFull(true)}
        />

        {isActive && guidance.data ? (
          <Card style={styles.metaCard}>
            <View style={styles.metaGrid}>
              <MetaItem
                label="Remaining distance"
                value={guidance.data.distance_text || "—"}
              />
              <MetaItem label="ETA" value={guidance.data.duration_text || "—"} />
            </View>
            <View style={[styles.track, { backgroundColor: colors.border }]}>
              <View
                style={[
                  styles.trackFill,
                  { backgroundColor: colors.primary, width: `${progressPct}%` },
                ]}
              />
            </View>
            <Text style={[styles.playbackTime, { color: colors.mutedForeground }]}>
              {Math.round(progressPct)}% of the way there
            </Text>
          </Card>
        ) : null}

        {isPlanned && directions.data ? (
          <Card style={styles.metaCard}>
            <View style={styles.metaGrid}>
              <MetaItem
                label="Route distance"
                value={directions.data.distance_text || "—"}
              />
              <MetaItem
                label="Estimated time"
                value={directions.data.duration_text || "—"}
              />
            </View>
          </Card>
        ) : null}

        {isCompleted && points.length > 1 ? (
          <Card style={styles.playback}>
            <View style={styles.playbackRow}>
              <Button
                label={playing ? "Pause" : playIndex >= points.length - 1 ? "Replay" : "Play"}
                fullWidth={false}
                variant="secondary"
                icon={
                  <Feather
                    name={playing ? "pause" : "play"}
                    size={16}
                    color={colors.secondaryForeground}
                  />
                }
                onPress={() => {
                  if (playIndex >= points.length - 1) setPlayIndex(0);
                  setPlaying((p) => !p);
                }}
              />
              <Text style={[styles.playbackCount, { color: colors.mutedForeground }]}>
                {playIndex + 1} / {points.length}
              </Text>
            </View>
            <View style={[styles.track, { backgroundColor: colors.border }]}>
              <View
                style={[
                  styles.trackFill,
                  {
                    backgroundColor: colors.primary,
                    width: `${((playIndex + 1) / points.length) * 100}%`,
                  },
                ]}
              />
            </View>
            {points[playIndex] ? (
              <Text style={[styles.playbackTime, { color: colors.mutedForeground }]}>
                {formatDateTime(points[playIndex].recorded_at)}
              </Text>
            ) : null}
          </Card>
        ) : null}

        {routeData && routeData.untracked_segment_count > 0 ? (
          <View style={[styles.warning, { backgroundColor: colors.card, borderColor: colors.warning }]}>
            <Feather name="alert-triangle" size={16} color={colors.warning} />
            <Text style={[styles.warningText, { color: colors.foreground }]}>
              {routeData.untracked_segment_count} untracked{" "}
              {routeData.untracked_segment_count === 1 ? "segment" : "segments"} ·{" "}
              {formatDistanceKm(routeData.untracked_distance_km)} without GPS coverage.
            </Text>
          </View>
        ) : null}

        <Card style={styles.metaCard}>
          <View style={styles.metaGrid}>
            <MetaItem label="Transport" value={transportLabel(data.mode_of_transport)} />
            <MetaItem label="Status" value={meta.label} />
            <MetaItem label="Started" value={formatTime(data.started_at)} />
            <MetaItem label="Ended" value={formatTime(data.ended_at)} />
          </View>
          {routeData ? (
            <>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <View style={styles.metaGrid}>
                <MetaItem label="Distance to cover" value={formatDistanceKm(distanceToCoverKm)} />
                <MetaItem label="Total distance covered" value={formatDistanceKm(routeData.total_distance_km)} />
                <MetaItem label="Tracked" value={formatDistanceKm(routeData.tracked_distance_km)} />
                <MetaItem label="Untracked" value={formatDistanceKm(routeData.untracked_distance_km)} />
                <MetaItem label="GPS points" value={String(routeData.point_count)} />
              </View>
            </>
          ) : null}
        </Card>

        {data.status === "CREATED" ? (
          <Button
            label="Start trip"
            onPress={handleStart}
            loading={busy || startTrip.isPending}
            icon={<Feather name="play" size={18} color={colors.primaryForeground} />}
          />
        ) : null}

        {isActive ? (
          <Button
            label="End trip"
            variant="destructive"
            onPress={handleEnd}
            loading={busy || endTrip.isPending}
            icon={<Feather name="square" size={16} color={colors.destructiveForeground} />}
          />
        ) : null}
      </ScrollView>

      {/* Full-screen navigation view (Google-Maps style) — a full-bleed map with
          the live turn-by-turn banner, an immersive tilted camera, and a bottom
          panel with remaining distance / ETA / progress and the End trip action. */}
      <Modal
        visible={navFull}
        animationType="slide"
        onRequestClose={() => setNavFull(false)}
        statusBarTranslucent
      >
        <View style={[styles.flex, { backgroundColor: colors.background }]}>
          <RouteMap
            route={routeData}
            playbackIndex={playbackIndex}
            destination={destinationCoord}
            origin={isPlanned ? origin : null}
            active={isActive}
            livePosition={livePosition}
            liveHeading={liveHeading}
            liveSpeed={liveSpeed}
            plannedRoute={plannedRoute}
            guidanceRoute={guidanceRoute}
            guidanceSteps={guidanceSteps}
            transport={trip.data?.mode_of_transport}
            fullscreen
          />

          <Pressable
            onPress={() => setNavFull(false)}
            style={[
              styles.navClose,
              {
                top: insets.top + 10,
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
            hitSlop={10}
          >
            <Feather name="x" size={22} color={colors.foreground} />
          </Pressable>

          <View
            style={[
              styles.navPanel,
              {
                paddingBottom: insets.bottom + 16,
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            <Text
              style={[styles.navDest, { color: colors.foreground }]}
              numberOfLines={1}
            >
              {data.destination_text}
            </Text>

            {isActive && guidance.data ? (
              <>
                <View style={styles.metaGrid}>
                  <MetaItem
                    label="Remaining distance"
                    value={guidance.data.distance_text || "—"}
                  />
                  <MetaItem label="ETA" value={guidance.data.duration_text || "—"} />
                </View>
                <View style={[styles.track, { backgroundColor: colors.border }]}>
                  <View
                    style={[
                      styles.trackFill,
                      { backgroundColor: colors.primary, width: `${progressPct}%` },
                    ]}
                  />
                </View>
                <Text style={[styles.playbackTime, { color: colors.mutedForeground }]}>
                  {Math.round(progressPct)}% of the way there
                </Text>
                <Button
                  label="End trip"
                  variant="destructive"
                  onPress={handleEnd}
                  loading={busy || endTrip.isPending}
                  icon={
                    <Feather name="square" size={16} color={colors.destructiveForeground} />
                  }
                />
              </>
            ) : isPlanned && directions.data ? (
              <View style={styles.metaGrid}>
                <MetaItem
                  label="Route distance"
                  value={directions.data.distance_text || "—"}
                />
                <MetaItem
                  label="Estimated time"
                  value={directions.data.duration_text || "—"}
                />
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center", gap: 12 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  backBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  topTitle: { fontFamily: "Inter_600SemiBold", fontSize: 17 },
  content: { paddingHorizontal: 20, gap: 16 },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  destination: { flex: 1, fontFamily: "Inter_700Bold", fontSize: 22 },
  liveBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  liveText: { fontFamily: "Inter_500Medium", fontSize: 13 },
  playback: { gap: 12 },
  playbackRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  playbackCount: { fontFamily: "Inter_500Medium", fontSize: 14 },
  playbackTime: { fontFamily: "Inter_400Regular", fontSize: 13 },
  track: { height: 6, borderRadius: 3, overflow: "hidden" },
  trackFill: { height: 6, borderRadius: 3 },
  warning: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  warningText: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, lineHeight: 18 },
  metaCard: { gap: 14 },
  metaGrid: { flexDirection: "row", flexWrap: "wrap", rowGap: 14 },
  metaItem: { width: "50%", gap: 3 },
  metaLabel: { fontFamily: "Inter_400Regular", fontSize: 12 },
  metaValue: { fontFamily: "Inter_500Medium", fontSize: 15 },
  divider: { height: 1 },
  navClose: {
    position: "absolute",
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  navPanel: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 12,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 8,
  },
  navDest: { fontFamily: "Inter_700Bold", fontSize: 18 },
});
