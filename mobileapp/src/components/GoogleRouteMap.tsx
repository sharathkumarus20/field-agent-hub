import { Feather } from "@expo/vector-icons";
import React, { useEffect, useMemo, useRef } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import { useColors } from "@/hooks/useColors";
import { env } from "@/src/lib/env";
import type { RouteResponse } from "@/src/types";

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
  height?: number;
  /**
   * Called when the Google Maps script fails to authenticate/load (bad or
   * restricted key, billing disabled, Maps JS API not enabled, or network).
   * The caller falls back to the SVG placeholder instead of showing Google's
   * "Something went wrong" error page.
   */
  onError?: () => void;
}

function isUntracked(type: string): boolean {
  return /untrack|gap/i.test(type);
}

interface MapColors {
  tracked: string;
  untracked: string;
  start: string;
  end: string;
  playback: string;
  background: string;
}

/**
 * Builds the self-contained HTML document that renders the route with the
 * Google Maps JavaScript API. All geometry is real lat/lng (no projection):
 * tracked legs are solid, untracked legs (GPS gaps) are dashed amber, and a
 * playback marker can be moved by calling `window.setPlayback(index)` via the
 * WebView's `injectJavaScript`.
 *
 * The API key is interpolated from env only — never hardcoded.
 */
function buildHtml(
  route: RouteResponse | null,
  apiKey: string,
  colors: MapColors,
  initialIndex: number,
  destination: MapLatLng | null,
  origin: MapLatLng | null,
): string {
  const points = (route?.points ?? []).map((p) => ({ lat: p.lat, lng: p.lng }));
  const segments = (route?.segments ?? []).map((seg) => ({
    start: { lat: seg.start.lat, lng: seg.start.lng },
    end: { lat: seg.end.lat, lng: seg.end.lng },
    untracked: isUntracked(seg.type),
  }));

  const payload = JSON.stringify({
    points,
    segments,
    colors,
    initialIndex,
    destination,
    origin,
  });
  const scriptSrc = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
    apiKey,
  )}&callback=initRouteMap`;

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <style>
      html, body, #map { height: 100%; margin: 0; padding: 0; }
      #map { background: ${colors.background}; }
    </style>
  </head>
  <body>
    <div id="map"></div>
    <script>
      var DATA = ${payload};
      var map = null;
      var playbackMarker = null;
      var errorReported = false;

      function reportMapError() {
        if (errorReported) return;
        errorReported = true;
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage('map-error');
        }
      }
      // Google calls this global when the API key is rejected (invalid or
      // referer/app-restricted key, billing disabled, or the Maps JS API not
      // enabled) — the exact cause of the "Something went wrong" screen.
      window.gm_authFailure = reportMapError;
      // Safety net: if the script never loads or initRouteMap never runs, bail
      // out so the RN side can swap in the SVG placeholder.
      setTimeout(function () { if (!map) reportMapError(); }, 8000);

      function makeDot(color, scale) {
        return {
          path: google.maps.SymbolPath.CIRCLE,
          fillColor: color,
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2,
          scale: scale,
        };
      }

      function drawRoute() {
        var bounds = new google.maps.LatLngBounds();
        DATA.points.forEach(function (p) { bounds.extend(p); });

        if (DATA.segments.length > 0) {
          DATA.segments.forEach(function (seg) {
            bounds.extend(seg.start);
            bounds.extend(seg.end);
            if (seg.untracked) {
              new google.maps.Polyline({
                path: [seg.start, seg.end],
                map: map,
                strokeOpacity: 0,
                icons: [{
                  icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: DATA.colors.untracked, scale: 3 },
                  offset: '0',
                  repeat: '16px',
                }],
              });
            } else {
              new google.maps.Polyline({
                path: [seg.start, seg.end],
                map: map,
                strokeColor: DATA.colors.tracked,
                strokeOpacity: 1,
                strokeWeight: 5,
              });
            }
          });
        } else if (DATA.points.length > 1) {
          new google.maps.Polyline({
            path: DATA.points,
            map: map,
            strokeColor: DATA.colors.tracked,
            strokeOpacity: 1,
            strokeWeight: 5,
          });
        }

        if (DATA.points.length > 0) {
          new google.maps.Marker({
            position: DATA.points[0],
            map: map,
            icon: makeDot(DATA.colors.start, 7),
            zIndex: 2,
          });
          new google.maps.Marker({
            position: DATA.points[DATA.points.length - 1],
            map: map,
            icon: makeDot(DATA.colors.end, 7),
            zIndex: 2,
          });
        }

        // Origin (current position) marker — shown before any GPS points.
        if (DATA.origin && DATA.points.length === 0) {
          bounds.extend(DATA.origin);
          new google.maps.Marker({
            position: DATA.origin,
            map: map,
            icon: makeDot(DATA.colors.playback, 7),
            zIndex: 2,
          });
        }

        // Destination pin + dashed "planned route" leg from the latest known
        // position (last GPS point, else the origin).
        if (DATA.destination) {
          bounds.extend(DATA.destination);
          new google.maps.Marker({
            position: DATA.destination,
            map: map,
            zIndex: 2,
          });
          var plannedFrom = DATA.points.length > 0
            ? DATA.points[DATA.points.length - 1]
            : DATA.origin;
          if (plannedFrom) {
            new google.maps.Polyline({
              path: [plannedFrom, DATA.destination],
              map: map,
              strokeOpacity: 0,
              icons: [{
                icon: { path: google.maps.SymbolPath.CIRCLE, strokeOpacity: 1, strokeColor: DATA.colors.playback, fillColor: DATA.colors.playback, fillOpacity: 1, scale: 3 },
                offset: '0',
                repeat: '14px',
              }],
            });
          }
        }

        var focusPoints = DATA.points.length
          + (DATA.destination ? 1 : 0)
          + (DATA.origin && DATA.points.length === 0 ? 1 : 0);
        if (focusPoints === 1) {
          var only = DATA.points[0] || DATA.destination || DATA.origin;
          map.setCenter(only);
          map.setZoom(15);
        } else if (focusPoints > 1) {
          map.fitBounds(bounds, 48);
        }

        setPlayback(DATA.initialIndex);
      }

      window.setPlayback = function (index) {
        if (!map) return;
        if (index == null || index < 0 || index >= DATA.points.length) {
          if (playbackMarker) { playbackMarker.setMap(null); playbackMarker = null; }
          return;
        }
        var pos = DATA.points[index];
        if (!playbackMarker) {
          playbackMarker = new google.maps.Marker({
            position: pos,
            map: map,
            icon: makeDot(DATA.colors.playback, 6),
            zIndex: 3,
          });
        } else {
          playbackMarker.setPosition(pos);
        }
      };

      window.initRouteMap = function () {
        var center = DATA.points.length > 0 ? DATA.points[0] : { lat: 0, lng: 0 };
        map = new google.maps.Map(document.getElementById('map'), {
          center: center,
          zoom: 13,
          disableDefaultUI: true,
          zoomControl: true,
          gestureHandling: 'greedy',
          clickableIcons: false,
        });
        drawRoute();
        // Signal readiness only once the map exists and the route is drawn, so
        // the RN side can flush the latest playback index. onLoadEnd is too
        // early: the Google Maps script loads asynchronously, so the map is
        // still null when the HTML document finishes loading.
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage('map-ready');
        }
      };
    </script>
    <script async defer src="${scriptSrc}" onerror="reportMapError()"></script>
  </body>
</html>`;
}

/**
 * Real Google Maps route renderer (used when EXPO_PUBLIC_GOOGLE_MAPS_API_KEY is
 * set). Renders the Google Maps JavaScript API inside a WebView so the same
 * implementation works on a device without a native map SDK or config plugin.
 * Tracked vs untracked styling and trip playback mirror the placeholder map.
 *
 * Native platforms only: react-native-webview has no web build, so on the web
 * preview the placeholder map is used instead (see RouteMap / getMapProvider).
 */
export function GoogleRouteMap({
  route,
  playbackIndex,
  destination,
  origin,
  height = 280,
  onError,
}: GoogleRouteMapProps) {
  const colors = useColors();
  const webRef = useRef<WebView>(null);
  const readyRef = useRef(false);

  const hasContent =
    (route != null && route.points.length > 0) || destination != null || origin != null;

  const mapColors = useMemo<MapColors>(
    () => ({
      tracked: colors.tracked,
      untracked: colors.untracked,
      start: colors.success,
      end: colors.destructive,
      playback: colors.primary,
      background: colors.muted,
    }),
    [colors],
  );

  const html = useMemo(
    () =>
      hasContent
        ? buildHtml(
            route,
            env.googleMapsApiKey,
            mapColors,
            playbackIndex ?? -1,
            destination ?? null,
            origin ?? null,
          )
        : null,
    // playbackIndex intentionally excluded: it is pushed via injectJavaScript so
    // the map is not rebuilt (and tiles not reloaded) on every playback step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [route, mapColors, hasContent, destination, origin],
  );

  useEffect(() => {
    readyRef.current = false;
  }, [html]);

  useEffect(() => {
    if (!readyRef.current || !webRef.current) return;
    const idx = playbackIndex ?? -1;
    webRef.current.injectJavaScript(
      `window.setPlayback && window.setPlayback(${idx}); true;`,
    );
  }, [playbackIndex]);

  if (!html) {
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
        <View style={styles.empty} pointerEvents="none">
          <Feather name="map-pin" size={28} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            No location points yet
          </Text>
        </View>
      </View>
    );
  }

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
      <WebView
        ref={webRef}
        originWhitelist={["*"]}
        source={{ html }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        androidLayerType={Platform.OS === "android" ? "hardware" : undefined}
        onMessage={(event: WebViewMessageEvent) => {
          // The Google Maps script failed to authenticate/load — fall back to
          // the SVG placeholder instead of Google's "Something went wrong" page.
          if (event.nativeEvent.data === "map-error") {
            onError?.();
            return;
          }
          // The page posts "map-ready" only after the Google Maps script has
          // loaded and the route is drawn — the reliable moment to push the
          // current playback position (onLoadEnd is too early; see initRouteMap).
          if (event.nativeEvent.data === "map-ready") {
            readyRef.current = true;
            const idx = playbackIndex ?? -1;
            webRef.current?.injectJavaScript(
              `window.setPlayback && window.setPlayback(${idx}); true;`,
            );
          }
        }}
        onError={() => onError?.()}
        onHttpError={() => onError?.()}
      />
      <View
        style={[styles.providerTag, { backgroundColor: colors.card, borderColor: colors.border }]}
        pointerEvents="none"
      >
        <Feather name="map" size={12} color={colors.mutedForeground} />
        <Text style={[styles.providerText, { color: colors.mutedForeground }]}>Map</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%", overflow: "hidden", borderWidth: 1 },
  webview: { flex: 1, backgroundColor: "transparent" },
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
