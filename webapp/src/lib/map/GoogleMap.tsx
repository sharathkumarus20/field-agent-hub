// Real Google Maps provider (used when VITE_GOOGLE_MAPS_API_KEY is set).
//
// Implements the same MapViewProps contract as the placeholder so it drops in
// without any page changes. Tracked legs are solid, untracked legs (GPS gaps)
// are dashed, and a playback highlight marker mirrors the placeholder. If the
// Maps script fails to load (e.g. bad key / referrer restriction), it falls
// back to the placeholder so the page never breaks.

/* eslint-disable @typescript-eslint/no-explicit-any */

import { useEffect, useRef, useState } from "react";
import { env } from "@/lib/env";
import {
  loadGoogleMaps,
  isGoogleMapsAuthFailed,
  onGoogleMapsAuthFailure,
} from "@/lib/map/googleMapsLoader";
import { PlaceholderMap } from "@/lib/map/PlaceholderMap";
import type { MapViewProps } from "@/lib/map/types";

// Kept in sync with the placeholder palette so switching providers is seamless.
const COLORS = {
  tracked: "#2563eb",
  untracked: "#e23636",
  start: "#22c35d",
  end: "#dc3545",
  destination: "#2563eb",
  current: "#f59e0b",
  highlight: "#f59e0b",
};

function markerColor(kind?: string): string {
  switch (kind) {
    case "start":
      return COLORS.start;
    case "end":
      return COLORS.end;
    case "destination":
      return COLORS.destination;
    case "current":
      return COLORS.current;
    default:
      return COLORS.destination;
  }
}

function dot(maps: any, color: string, scale: number) {
  return {
    path: maps.SymbolPath.CIRCLE,
    fillColor: color,
    fillOpacity: 1,
    strokeColor: "#ffffff",
    strokeWeight: 2,
    scale,
  };
}

export function GoogleMap({
  markers = [],
  polylines = [],
  highlight = null,
  center = null,
  className,
  emptyMessage = "Map preview",
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const staticOverlaysRef = useRef<any[]>([]);
  const highlightMarkerRef = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // Initialize the map once.
  useEffect(() => {
    let cancelled = false;

    // If the key was already rejected by a previous instance, skip straight to
    // the placeholder rather than mounting another broken map.
    if (isGoogleMapsAuthFailed()) {
      setFailed(true);
      return;
    }
    // Fall back to the placeholder if Google rejects the key at render time
    // (invalid key / API not enabled / referrer restriction).
    const unsubscribe = onGoogleMapsAuthFailure(() => {
      if (!cancelled) setFailed(true);
    });

    loadGoogleMaps(env.googleMapsApiKey)
      .then((maps) => {
        if (cancelled || !containerRef.current) return;
        mapRef.current = new maps.Map(containerRef.current, {
          center: { lat: 20.5937, lng: 78.9629 }, // India centroid as a neutral default
          zoom: 5,
          disableDefaultUI: true,
          zoomControl: true,
          gestureHandling: "greedy",
          clickableIcons: false,
        });
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // Draw static geometry (polylines + markers) and fit the viewport.
  // Deliberately excludes `highlight` so playback does not rebuild the route
  // or refit bounds on every step.
  useEffect(() => {
    const maps = (window as any).google?.maps;
    if (!ready || !maps || !mapRef.current) return;
    const map = mapRef.current;

    staticOverlaysRef.current.forEach((o) => o.setMap(null));
    staticOverlaysRef.current = [];

    const bounds = new maps.LatLngBounds();
    let hasGeometry = false;

    polylines.forEach((pl) => {
      if (pl.path.length < 2) return;
      pl.path.forEach((p) => {
        bounds.extend(p);
        hasGeometry = true;
      });
      const planned = pl.variant === "planned";
      const untracked = pl.variant === "untracked";
      const line = new maps.Polyline(
        planned
          ? {
              path: pl.path,
              map,
              strokeColor: COLORS.tracked,
              strokeOpacity: 0.4,
              strokeWeight: 4,
              zIndex: 1,
            }
          : untracked
          ? {
              path: pl.path,
              map,
              strokeOpacity: 0,
              zIndex: 2,
              icons: [
                {
                  icon: {
                    path: "M 0,-1 0,1",
                    strokeOpacity: 1,
                    strokeColor: COLORS.untracked,
                    scale: 3,
                  },
                  offset: "0",
                  repeat: "14px",
                },
              ],
            }
          : {
              path: pl.path,
              map,
              strokeColor: COLORS.tracked,
              strokeOpacity: 1,
              strokeWeight: 5,
              zIndex: 3,
            },
      );
      staticOverlaysRef.current.push(line);
    });

    markers.forEach((m) => {
      bounds.extend(m.position);
      hasGeometry = true;
      const mk = new maps.Marker({
        position: m.position,
        map,
        icon: dot(maps, markerColor(m.kind), 7),
        title: m.label,
        zIndex: 3,
      });
      staticOverlaysRef.current.push(mk);
    });

    if (center) {
      map.setCenter(center);
    } else if (hasGeometry) {
      // Defensive: if the Maps object is in a degraded state (e.g. key auth
      // failure), bounds corners can be undefined — never let that crash the
      // page (previously threw "reading 'equals'" during playback).
      const ne = bounds.getNorthEast?.();
      const sw = bounds.getSouthWest?.();
      if (ne && sw && typeof ne.equals === "function") {
        if (ne.equals(sw)) {
          // Single point — fitBounds would over-zoom.
          map.setCenter(ne);
          map.setZoom(15);
        } else {
          map.fitBounds(bounds, 48);
        }
      }
    }
  }, [ready, polylines, markers, center]);

  // Manage the playback highlight marker independently (create / move / clear).
  useEffect(() => {
    const maps = (window as any).google?.maps;
    if (!ready || !maps || !mapRef.current) return;

    if (!highlight) {
      if (highlightMarkerRef.current) {
        highlightMarkerRef.current.setMap(null);
        highlightMarkerRef.current = null;
      }
      return;
    }

    if (!highlightMarkerRef.current) {
      highlightMarkerRef.current = new maps.Marker({
        position: highlight,
        map: mapRef.current,
        icon: dot(maps, COLORS.highlight, 6),
        zIndex: 4,
      });
    } else {
      highlightMarkerRef.current.setPosition(highlight);
    }
  }, [ready, highlight]);

  // If the script cannot load, degrade gracefully to the placeholder.
  if (failed) {
    return (
      <PlaceholderMap
        markers={markers}
        polylines={polylines}
        highlight={highlight}
        center={center}
        className={className}
        emptyMessage={emptyMessage}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className={className}
      style={{
        width: "100%",
        height: "100%",
        minHeight: 280,
        borderRadius: 12,
        overflow: "hidden",
      }}
      data-testid="google-map"
    />
  );
}
