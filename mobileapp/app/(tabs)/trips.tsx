import { Feather } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";
import { TripSummaryRow } from "@/src/components/TripSummaryRow";
import { Button } from "@/src/components/ui/Button";
import { Card } from "@/src/components/ui/Card";
import { FilterChip } from "@/src/components/ui/FilterChip";
import { ScreenContainer } from "@/src/components/ui/ScreenContainer";
import { useMyOverview } from "@/src/hooks/queries";
import { showConfirm } from "@/src/lib/alert";
import { TRIP_STATUS_META, transportLabel } from "@/src/lib/format";
import {
  STATUS_FILTERS,
  type StatusFilterKey,
  matchesStatusFilter,
} from "@/src/lib/trip-filters";

export default function TripsScreen() {
  const colors = useColors();
  // All-time overview supplies per-trip source (assigned/self) + distance so
  // the search and status filters (incl. Assigned / My Trips) work here.
  const { data, isLoading, refetch, isRefetching } = useMyOverview({});

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>("all");

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const trips = useMemo(() => data?.trips ?? [], [data?.trips]);
  const activeTrip = trips.find((t) => t.status === "ACTIVE");

  const filteredTrips = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trips.filter((t) => {
      if (!matchesStatusFilter(t, statusFilter)) return false;
      if (!q) return true;
      const haystack = [
        t.destination_text,
        t.customer_name ?? "",
        transportLabel(t.mode_of_transport),
        t.assigned_by ?? "",
        TRIP_STATUS_META[t.status].label,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [trips, search, statusFilter]);

  function handleNew() {
    // A field agent can only run one trip at a time — block starting another
    // while one is in progress and offer to open the active one instead.
    if (activeTrip) {
      showConfirm(
        "Trip in progress",
        "You already have a trip in progress. Finish it before starting a new one.",
        {
          confirmText: "Open active trip",
          cancelText: "Dismiss",
          onConfirm: () => router.push(`/trip/${activeTrip.id}`),
        },
      );
      return;
    }
    router.push("/trip/new");
  }

  return (
    <ScreenContainer
      scroll
      refreshControl={
        <RefreshControl
          refreshing={isRefetching && !isLoading}
          onRefresh={refetch}
          tintColor={colors.primary}
        />
      }
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.foreground }]}>
          My trips
        </Text>
        <Button
          label="New"
          fullWidth={false}
          icon={
            <Feather name="plus" size={16} color={colors.primaryForeground} />
          }
          onPress={handleNew}
          style={styles.newBtn}
        />
      </View>

      {/* Search */}
      <View
        style={[
          styles.searchBar,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Feather name="search" size={18} color={colors.mutedForeground} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search trips, customers, admins…"
          placeholderTextColor={colors.mutedForeground}
          style={[styles.searchInput, { color: colors.foreground }]}
          returnKeyType="search"
        />
        {search.length > 0 ? (
          <Pressable onPress={() => setSearch("")} hitSlop={8}>
            <Feather name="x-circle" size={18} color={colors.mutedForeground} />
          </Pressable>
        ) : null}
      </View>

      {/* Status filters */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={styles.chipScroll}
      >
        {STATUS_FILTERS.map((f) => (
          <FilterChip
            key={f.key}
            label={f.label}
            active={statusFilter === f.key}
            onPress={() => setStatusFilter(f.key)}
          />
        ))}
      </ScrollView>

      {isLoading && !data ? (
        <Text style={[styles.muted, { color: colors.mutedForeground }]}>
          Loading trips…
        </Text>
      ) : trips.length === 0 ? (
        <Card>
          <View style={styles.empty}>
            <Feather name="map" size={28} color={colors.mutedForeground} />
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              No trips yet
            </Text>
            <Text style={[styles.muted, { color: colors.mutedForeground }]}>
              Tap “New” to plan and start your first field trip.
            </Text>
          </View>
        </Card>
      ) : filteredTrips.length === 0 ? (
        <Card>
          <View style={styles.empty}>
            <Feather name="inbox" size={26} color={colors.mutedForeground} />
            <Text style={[styles.muted, { color: colors.mutedForeground }]}>
              No trips match your filters.
            </Text>
          </View>
        </Card>
      ) : (
        <View style={styles.list}>
          {filteredTrips.map((trip) => (
            <TripSummaryRow key={trip.id} item={trip} />
          ))}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
    marginBottom: 16,
  },
  title: { fontFamily: "Inter_700Bold", fontSize: 26 },
  newBtn: { paddingHorizontal: 16, minHeight: 42 },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontFamily: "Inter_400Regular", fontSize: 15 },
  chipScroll: { marginBottom: 14, marginHorizontal: -16 },
  chipRow: { gap: 8, paddingHorizontal: 16 },
  list: { gap: 10, paddingBottom: 100 },
  muted: { fontFamily: "Inter_400Regular", fontSize: 14 },
  empty: { alignItems: "center", gap: 8, paddingVertical: 16 },
  emptyTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
});
