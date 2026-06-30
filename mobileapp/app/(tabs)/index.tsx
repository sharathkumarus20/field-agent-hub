import { Feather } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useMemo } from "react";
import { RefreshControl, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { Badge } from "@/src/components/ui/Badge";
import { Button } from "@/src/components/ui/Button";
import { Card } from "@/src/components/ui/Card";
import { ScreenContainer } from "@/src/components/ui/ScreenContainer";
import { TripListItem } from "@/src/components/TripListItem";
import { useMyTrips } from "@/src/hooks/queries";
import { useAuth } from "@/src/store/auth-context";

function StatTile({
  label,
  value,
  icon,
}: {
  label: string;
  value: string | number;
  icon: keyof typeof Feather.glyphMap;
}) {
  const colors = useColors();
  return (
    <Card style={styles.stat}>
      <Feather name={icon} size={18} color={colors.primary} />
      <Text style={[styles.statValue, { color: colors.foreground }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
        {label}
      </Text>
    </Card>
  );
}

export default function DashboardScreen() {
  const colors = useColors();
  const { employee } = useAuth();
  const { data: trips, isLoading, refetch, isRefetching } = useMyTrips();

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const stats = useMemo(() => {
    const list = trips ?? [];
    return {
      active: list.filter((t) => t.status === "ACTIVE").length,
      completed: list.filter((t) => t.status === "COMPLETED").length,
      total: list.length,
    };
  }, [trips]);

  const activeTrip = (trips ?? []).find((t) => t.status === "ACTIVE");
  const recent = (trips ?? []).slice(0, 4);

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
        <View>
          <Text style={[styles.greeting, { color: colors.mutedForeground }]}>
            Welcome back
          </Text>
          <Text style={[styles.name, { color: colors.foreground }]}>
            {employee?.name ?? "Field agent"}
          </Text>
        </View>
        {employee?.branch?.name ? (
          <Badge label={employee.branch.name} tone="primary" />
        ) : null}
      </View>

      <View style={styles.statsRow}>
        <StatTile label="Active" value={stats.active} icon="navigation" />
        <StatTile label="Completed" value={stats.completed} icon="check-circle" />
        <StatTile label="Total" value={stats.total} icon="map" />
      </View>

      {activeTrip ? (
        <Card style={styles.activeCard}>
          <View style={styles.activeTop}>
            <Badge label="Trip in progress" tone="primary" />
            <Feather name="radio" size={18} color={colors.primary} />
          </View>
          <Text style={[styles.activeDest, { color: colors.foreground }]} numberOfLines={1}>
            {activeTrip.destination_text}
          </Text>
          <Button
            label="Open active trip"
            onPress={() => router.push(`/trip/${activeTrip.id}`)}
          />
        </Card>
      ) : (
        <Button
          label="Start a new trip"
          icon={<Feather name="plus" size={18} color={colors.primaryForeground} />}
          onPress={() => router.push("/trip/new")}
        />
      )}

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
          Recent trips
        </Text>
        {(trips ?? []).length > 0 ? (
          <Text
            style={[styles.link, { color: colors.primary }]}
            onPress={() => router.push("/trips")}
          >
            View all
          </Text>
        ) : null}
      </View>

      {isLoading ? (
        <Text style={[styles.muted, { color: colors.mutedForeground }]}>
          Loading trips…
        </Text>
      ) : recent.length === 0 ? (
        <Card>
          <View style={styles.empty}>
            <Feather name="map-pin" size={26} color={colors.mutedForeground} />
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              No trips yet
            </Text>
            <Text style={[styles.muted, { color: colors.mutedForeground }]}>
              Start your first field trip to see it here.
            </Text>
          </View>
        </Card>
      ) : (
        <View style={styles.list}>
          {recent.map((trip) => (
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
  greeting: { fontFamily: "Inter_400Regular", fontSize: 14 },
  name: { fontFamily: "Inter_700Bold", fontSize: 24 },
  statsRow: { flexDirection: "row", gap: 12, marginBottom: 20 },
  stat: { flex: 1, gap: 6, alignItems: "flex-start" },
  statValue: { fontFamily: "Inter_700Bold", fontSize: 22 },
  statLabel: { fontFamily: "Inter_400Regular", fontSize: 12 },
  activeCard: { gap: 12, marginBottom: 24 },
  activeTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  activeDest: { fontFamily: "Inter_600SemiBold", fontSize: 17 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
    marginBottom: 12,
  },
  sectionTitle: { fontFamily: "Inter_600SemiBold", fontSize: 18 },
  link: { fontFamily: "Inter_500Medium", fontSize: 14 },
  list: { gap: 10, paddingBottom: 100 },
  muted: { fontFamily: "Inter_400Regular", fontSize: 14 },
  empty: { alignItems: "center", gap: 8, paddingVertical: 16 },
  emptyTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
});
