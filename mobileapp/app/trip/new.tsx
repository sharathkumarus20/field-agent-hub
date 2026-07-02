import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { ApiError } from "@/src/api/client";
import {
  getDistance,
  getPlaceDetails,
  reverseGeocode,
} from "@/src/api/places.api";
import { Button } from "@/src/components/ui/Button";
import { TextField } from "@/src/components/ui/TextField";
import {
  useCreateTrip,
  useMyTrips,
  usePlaceAutocomplete,
} from "@/src/hooks/queries";
import { showAlert, showConfirm } from "@/src/lib/alert";
import {
  TRANSPORT_OPTIONS,
  transportLabel,
  transportTravelMode,
} from "@/src/lib/format";
import { getCurrentLocation } from "@/src/lib/location";
import type { DistanceResult, PlaceDetails, PlaceSuggestion } from "@/src/types";

function newSessionToken(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function NewTripScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const createTrip = useCreateTrip();
  // Only one trip may run at a time. This screen is normally unreachable while a
  // trip is active (the trips/dashboard entry points guard it), but guard here
  // too in case it's opened directly (deep link, stale navigation).
  const { data: trips } = useMyTrips();
  const activeTrip = (trips ?? []).find((t) => t.status === "ACTIVE");

  // When opened from an admin assignment, the destination (and optionally
  // coordinates + customer) are pre-filled. The agent still picks transport and
  // uses the same create→start flow; the assignment id links them server-side.
  const params = useLocalSearchParams<{
    assignmentId?: string;
    destination?: string;
    customerName?: string;
    lat?: string;
    lng?: string;
  }>();
  const assignmentId = typeof params.assignmentId === "string" ? params.assignmentId : undefined;
  const assignmentCustomer =
    typeof params.customerName === "string" && params.customerName.length > 0
      ? params.customerName
      : null;

  const [transport, setTransport] = useState<string>(TRANSPORT_OPTIONS[2].value);
  const [destination, setDestination] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Destination search state.
  const [sessionToken, setSessionToken] = useState(newSessionToken);
  const [debounced, setDebounced] = useState("");
  const [searchEnabled, setSearchEnabled] = useState(true);
  const [selected, setSelected] = useState<PlaceDetails | null>(null);
  const [resolving, setResolving] = useState(false);
  const [distance, setDistance] = useState<DistanceResult | null>(null);
  const [distanceLoading, setDistanceLoading] = useState(false);
  const [distanceNote, setDistanceNote] = useState<string | null>(null);
  // Monotonic id so a slow details/distance response from an earlier selection
  // (or one abandoned by further typing) can't clobber the current one.
  const selectionRef = useRef(0);

  // Current location ("Your location" origin, like Google Maps). Best-effort:
  // fetched once on mount; the address is resolved via the backend.
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [originAddress, setOriginAddress] = useState<string | null>(null);
  const [originStatus, setOriginStatus] = useState<
    "loading" | "ready" | "unavailable"
  >("loading");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const loc = await getCurrentLocation();
        if (cancelled) return;
        setOrigin(loc);
        setOriginStatus("ready");
        try {
          const res = await reverseGeocode(loc);
          if (!cancelled && res.formatted_address) {
            setOriginAddress(res.formatted_address);
          }
        } catch {
          // Best-effort: keep the generic "Current location" label.
        }
      } catch {
        if (!cancelled) setOriginStatus("unavailable");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Prefill from an assignment (runs once). If coordinates were provided we pin
  // the place immediately so distance/ETA loads without a Places lookup; the
  // agent can still edit the destination, which clears the pin as usual.
  const prefilledRef = useRef(false);
  useEffect(() => {
    if (prefilledRef.current) return;
    const dest = typeof params.destination === "string" ? params.destination : "";
    if (!dest) return;
    prefilledRef.current = true;
    setDestination(dest);
    setSearchEnabled(false);
    const lat = params.lat ? Number(params.lat) : NaN;
    const lng = params.lng ? Number(params.lng) : NaN;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      setSelected({
        place_id: "",
        formatted_address: dest,
        lat,
        lng,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.destination, params.lat, params.lng]);

  // Debounce the typed text before hitting the autocomplete endpoint.
  useEffect(() => {
    const t = setTimeout(() => setDebounced(destination), 300);
    return () => clearTimeout(t);
  }, [destination]);

  const suggestionsQuery = usePlaceAutocomplete(
    searchEnabled ? debounced : "",
    sessionToken,
    origin,
  );
  const suggestions = suggestionsQuery.data ?? [];
  const showSuggestions =
    searchEnabled && destination.trim().length >= 3 && suggestions.length > 0;

  const canSubmit =
    destination.trim().length > 0 && !createTrip.isPending && !activeTrip;

  function handleChangeDestination(text: string) {
    setDestination(text);
    if (error) setError(null);
    setSearchEnabled(true);
    // Any manual edit abandons a previously pinned place and any in-flight
    // details/distance work started for it. Clear the in-flight spinners too:
    // the abandoned request's `finally` blocks intentionally skip state
    // updates once the requestId no longer matches, so they must be reset
    // here or a stale "Pinning location…" spinner could stick forever.
    selectionRef.current += 1;
    setResolving(false);
    setDistanceLoading(false);
    if (selected) {
      setSelected(null);
      setDistance(null);
      setDistanceNote(null);
    }
  }

  async function loadDistance(details: PlaceDetails, requestId: number) {
    setDistanceLoading(true);
    setDistance(null);
    setDistanceNote(null);
    try {
      const from = origin ?? (await getCurrentLocation());
      const result = await getDistance(
        from,
        { lat: details.lat, lng: details.lng },
        transportTravelMode(transport),
      );
      if (selectionRef.current !== requestId) return;
      setDistance(result);
    } catch (err) {
      if (selectionRef.current !== requestId) return;
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Distance from your location isn't available right now.";
      setDistanceNote(message);
    } finally {
      if (selectionRef.current === requestId) setDistanceLoading(false);
    }
  }

  async function handleSelectSuggestion(suggestion: PlaceSuggestion) {
    const requestId = (selectionRef.current += 1);
    setSearchEnabled(false);
    setDestination(suggestion.description);
    setDistance(null);
    setDistanceNote(null);
    setResolving(true);
    try {
      const details = await getPlaceDetails(suggestion.place_id, sessionToken);
      if (selectionRef.current !== requestId) return;
      setSelected(details);
      // Places billing: a session ends once details are fetched.
      setSessionToken(newSessionToken());
      // Distance/ETA is loaded by the effect below (keyed on the selected
      // place + transport mode) so switching transport recomputes it.
    } catch {
      // Non-fatal: keep the typed text; the backend will geocode on create.
      if (selectionRef.current !== requestId) return;
      setSelected(null);
    } finally {
      if (selectionRef.current === requestId) setResolving(false);
    }
  }

  // Load (and reload) the distance/ETA whenever a place is pinned or the
  // transport mode changes, so the travel time always matches the selected
  // mode — like switching modes in Google Maps.
  useEffect(() => {
    if (!selected) return;
    const requestId = (selectionRef.current += 1);
    void loadDistance(selected, requestId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, transport]);

  async function handleCreate() {
    if (activeTrip) {
      showConfirm(
        "Trip in progress",
        "You already have a trip in progress. Finish it before starting a new one.",
        {
          confirmText: "Open active trip",
          cancelText: "Dismiss",
          onConfirm: () => router.replace(`/trip/${activeTrip.id}`),
        },
      );
      return;
    }
    if (!canSubmit) return;
    setError(null);
    try {
      const trip = await createTrip.mutateAsync({
        mode_of_transport: transport,
        destination_text: selected?.formatted_address ?? destination.trim(),
        destination_lat: selected?.lat,
        destination_lng: selected?.lng,
        assignment_id: assignmentId ?? null,
      });
      router.replace(`/trip/${trip.id}`);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Couldn't create the trip.";
      setError(message);
      showAlert("Couldn't create trip", message);
    }
  }

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Text style={[styles.topTitle, { color: colors.foreground }]}>
          New trip
        </Text>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Feather name="x" size={24} color={colors.foreground} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 24 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {assignmentId ? (
            <View
              style={[
                styles.assignmentBanner,
                {
                  backgroundColor: colors.accent,
                  borderColor: colors.primary,
                  borderRadius: colors.radius + 2,
                },
              ]}
            >
              <Feather name="clipboard" size={18} color={colors.primary} />
              <Text
                style={[styles.assignmentBannerText, { color: colors.foreground }]}
              >
                {assignmentCustomer
                  ? `Assigned trip for ${assignmentCustomer}. Pick your transport, then create to start.`
                  : "Assigned trip. Pick your transport, then create to start."}
              </Text>
            </View>
          ) : null}

          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.foreground }]}>
              Mode of transport
            </Text>
            <View style={styles.transportGrid}>
              {TRANSPORT_OPTIONS.map((option) => {
                const selectedTransport = option.value === transport;
                return (
                  <Pressable
                    key={option.value}
                    onPress={() => setTransport(option.value)}
                    style={[
                      styles.transportCard,
                      {
                        backgroundColor: selectedTransport
                          ? colors.accent
                          : colors.card,
                        borderColor: selectedTransport
                          ? colors.primary
                          : colors.border,
                        borderRadius: colors.radius + 2,
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={
                        option.icon as keyof typeof MaterialCommunityIcons.glyphMap
                      }
                      size={22}
                      color={
                        selectedTransport ? colors.primary : colors.mutedForeground
                      }
                    />
                    <Text
                      style={[
                        styles.transportLabel,
                        {
                          color: selectedTransport
                            ? colors.foreground
                            : colors.mutedForeground,
                        },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.section}>
            <View
              style={[
                styles.originRow,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderRadius: colors.radius,
                },
              ]}
            >
              <MaterialCommunityIcons
                name="crosshairs-gps"
                size={18}
                color={
                  originStatus === "unavailable"
                    ? colors.mutedForeground
                    : colors.primary
                }
              />
              <View style={styles.flex}>
                <Text style={[styles.originTitle, { color: colors.foreground }]}>
                  Your location
                </Text>
                <Text
                  style={[
                    styles.originSubtitle,
                    { color: colors.mutedForeground },
                  ]}
                  numberOfLines={1}
                >
                  {originStatus === "loading"
                    ? "Locating…"
                    : originStatus === "unavailable"
                      ? "Current location unavailable"
                      : (originAddress ?? "Current location")}
                </Text>
              </View>
              {originStatus === "loading" ? (
                <ActivityIndicator size="small" color={colors.mutedForeground} />
              ) : null}
            </View>

            <TextField
              label="Destination"
              placeholder="Search an address or place"
              value={destination}
              onChangeText={handleChangeDestination}
              error={error}
              autoCorrect={false}
            />

            {suggestionsQuery.isFetching && showSuggestions === false &&
            searchEnabled &&
            destination.trim().length >= 3 ? (
              <View style={styles.searchingRow}>
                <ActivityIndicator size="small" color={colors.mutedForeground} />
                <Text
                  style={[styles.searchingText, { color: colors.mutedForeground }]}
                >
                  Searching…
                </Text>
              </View>
            ) : null}

            {showSuggestions ? (
              <View
                style={[
                  styles.suggestions,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderRadius: colors.radius,
                  },
                ]}
              >
                {suggestions.map((item, index) => (
                  <Pressable
                    key={item.place_id}
                    onPress={() => handleSelectSuggestion(item)}
                    style={[
                      styles.suggestionRow,
                      index > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: colors.border,
                      },
                    ]}
                  >
                    <Feather
                      name="map-pin"
                      size={16}
                      color={colors.mutedForeground}
                      style={styles.suggestionIcon}
                    />
                    <View style={styles.flex}>
                      <Text
                        style={[
                          styles.suggestionMain,
                          { color: colors.foreground },
                        ]}
                        numberOfLines={1}
                      >
                        {item.main_text}
                      </Text>
                      {item.secondary_text ? (
                        <Text
                          style={[
                            styles.suggestionSecondary,
                            { color: colors.mutedForeground },
                          ]}
                          numberOfLines={1}
                        >
                          {item.secondary_text}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {resolving ? (
              <View style={styles.searchingRow}>
                <ActivityIndicator size="small" color={colors.mutedForeground} />
                <Text
                  style={[styles.searchingText, { color: colors.mutedForeground }]}
                >
                  Pinning location…
                </Text>
              </View>
            ) : null}

            {selected ? (
              <View
                style={[
                  styles.pinCard,
                  {
                    backgroundColor: colors.accent,
                    borderColor: colors.primary,
                    borderRadius: colors.radius + 2,
                  },
                ]}
              >
                <View style={styles.pinRow}>
                  <MaterialCommunityIcons
                    name="map-marker-check"
                    size={20}
                    color={colors.primary}
                  />
                  <Text
                    style={[styles.pinAddress, { color: colors.foreground }]}
                  >
                    {selected.formatted_address}
                  </Text>
                </View>

                {distanceLoading ? (
                  <View style={styles.searchingRow}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text
                      style={[
                        styles.searchingText,
                        { color: colors.mutedForeground },
                      ]}
                    >
                      Measuring distance…
                    </Text>
                  </View>
                ) : distance ? (
                  <View style={styles.distanceRow}>
                    <Feather name="navigation" size={14} color={colors.primary} />
                    <Text style={[styles.distanceText, { color: colors.primary }]}>
                      {distance.distance_text} · {distance.duration_text} by{" "}
                      {transportLabel(transport)}
                    </Text>
                  </View>
                ) : distanceNote ? (
                  <Text
                    style={[styles.pinNote, { color: colors.mutedForeground }]}
                  >
                    {distanceNote}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>

          {activeTrip ? (
            <View
              style={[
                styles.activeBanner,
                {
                  backgroundColor: colors.accent,
                  borderColor: colors.primary,
                  borderRadius: colors.radius + 2,
                },
              ]}
            >
              <Feather name="alert-circle" size={18} color={colors.primary} />
              <Text style={[styles.activeBannerText, { color: colors.foreground }]}>
                You have a trip in progress. Finish it before starting a new one.
              </Text>
            </View>
          ) : null}

          <Button
            label="Create trip"
            onPress={handleCreate}
            loading={createTrip.isPending}
            disabled={!canSubmit}
          />
          <Text style={[styles.hint, { color: colors.mutedForeground }]}>
            You'll start tracking from the trip screen once you're ready to go.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  topTitle: { fontFamily: "Inter_700Bold", fontSize: 20 },
  content: { paddingHorizontal: 20, paddingTop: 12, gap: 24 },
  section: { gap: 12 },
  label: { fontFamily: "Inter_500Medium", fontSize: 14 },
  transportGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  transportCard: {
    width: "47%",
    flexGrow: 1,
    gap: 8,
    padding: 16,
    borderWidth: 1.5,
  },
  transportLabel: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  originRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
  },
  originTitle: { fontFamily: "Inter_500Medium", fontSize: 14 },
  originSubtitle: { fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 1 },
  searchingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchingText: { fontFamily: "Inter_400Regular", fontSize: 13 },
  suggestions: { borderWidth: 1, overflow: "hidden" },
  suggestionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  suggestionIcon: { marginTop: 1 },
  suggestionMain: { fontFamily: "Inter_500Medium", fontSize: 15 },
  suggestionSecondary: { fontFamily: "Inter_400Regular", fontSize: 13, marginTop: 2 },
  pinCard: { padding: 14, borderWidth: 1.5, gap: 10 },
  pinRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  pinAddress: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 14, lineHeight: 20 },
  distanceRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  distanceText: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  pinNote: { fontFamily: "Inter_400Regular", fontSize: 13 },
  activeBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderWidth: 1.5,
  },
  activeBannerText: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, lineHeight: 18 },
  assignmentBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderWidth: 1.5,
  },
  assignmentBannerText: { flex: 1, fontFamily: "Inter_500Medium", fontSize: 13, lineHeight: 18 },
  hint: { fontFamily: "Inter_400Regular", fontSize: 13, textAlign: "center" },
});
