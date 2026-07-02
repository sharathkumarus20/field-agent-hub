import { Feather } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback } from "react";
import { RefreshControl, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { Button } from "@/src/components/ui/Button";
import { Card } from "@/src/components/ui/Card";
import { ScreenContainer } from "@/src/components/ui/ScreenContainer";
import { TripListItem } from "@/src/components/TripListItem";
import { useMyTrips } from "@/src/hooks/queries";
import { showConfirm } from "@/src/lib/alert";

export default function TripsScreen() {
  const colors = useColors();
  const { data: trips, isLoading, refetch, isRefetching } = useMyTrips();

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const list = trips ?? [];
  const activeTrip = list.find((t) => t.status === "ACTIVE");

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
        <Text style={[styles.title, { color: colors.foreground }]}>My trips</Text>
        <Button
          label="New"
          fullWidth={false}
          icon={<Feather name="plus" size={16} color={colors.primaryForeground} />}
          onPress={handleNew}
          style={styles.newBtn}
        />
      </View>

      {isLoading ? (
        <Text style={[styles.muted, { color: colors.mutedForeground }]}>
          Loading trips…
        </Text>
      ) : list.length === 0 ? (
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
      ) : (
        <View style={styles.list}>
          {list.map((trip) => (
            <TripListItem key={trip.id} trip={trip} />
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
    marginBottom: 20,
  },
  title: { fontFamily: "Inter_700Bold", fontSize: 26 },
  newBtn: { paddingHorizontal: 16, minHeight: 42 },
  list: { gap: 10, paddingBottom: 100 },
  muted: { fontFamily: "Inter_400Regular", fontSize: 14 },
  empty: { alignItems: "center", gap: 8, paddingVertical: 16 },
  emptyTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
});
