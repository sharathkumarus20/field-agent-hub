import { Feather } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, { useCallback } from "react";
import { RefreshControl, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { Card } from "@/src/components/ui/Card";
import { ScreenContainer } from "@/src/components/ui/ScreenContainer";
import { useMyAnalytics } from "@/src/hooks/queries";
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

function formatLabel(label: string): string {
  return label
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function BarRow({
  label,
  value,
  max,
}: {
  label: string;
  value: number;
  max: number;
}) {
  const colors = useColors();
  const pct = max > 0 ? Math.max(0.04, value / max) : 0;
  return (
    <View style={styles.barRow}>
      <Text style={[styles.barLabel, { color: colors.mutedForeground }]} numberOfLines={1}>
        {label}
      </Text>
      <View style={[styles.barTrack, { backgroundColor: colors.muted }]}>
        <View
          style={[
            styles.barFill,
            { backgroundColor: colors.primary, width: `${pct * 100}%` },
          ]}
        />
      </View>
      <Text style={[styles.barValue, { color: colors.foreground }]}>{value}</Text>
    </View>
  );
}

export default function AnalyticsScreen() {
  const colors = useColors();
  const { employee } = useAuth();
  const { data, isLoading, refetch, isRefetching } = useMyAnalytics();

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const totals = data?.totals;
  const distance = data?.distance;
  const transport = data?.trips_by_transport ?? [];
  const weekly = data?.completed_last_7_days ?? [];

  const transportMax = transport.reduce((m, t) => Math.max(m, t.count), 0);
  const weeklyMax = weekly.reduce((m, d) => Math.max(m, d.count), 0);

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
        <Text style={[styles.title, { color: colors.foreground }]}>Analytics</Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          {employee?.name ? `Your stats, ${employee.name}` : "Your personal stats"}
        </Text>
      </View>

      {isLoading && !data ? (
        <Text style={[styles.muted, { color: colors.mutedForeground }]}>
          Loading analytics…
        </Text>
      ) : !totals || !distance ? (
        <Card>
          <View style={styles.empty}>
            <Feather name="bar-chart-2" size={26} color={colors.mutedForeground} />
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              No data yet
            </Text>
            <Text style={[styles.muted, { color: colors.mutedForeground }]}>
              Complete a trip to see your analytics here.
            </Text>
          </View>
        </Card>
      ) : (
        <>
          <View style={styles.statsRow}>
            <StatTile label="Total trips" value={totals.total_trips} icon="map" />
            <StatTile label="Active" value={totals.trips_active} icon="navigation" />
            <StatTile label="Completed" value={totals.trips_completed} icon="check-circle" />
          </View>

          <View style={styles.statsRow}>
            <StatTile label="Today" value={totals.completed_today} icon="sun" />
            <StatTile label="This week" value={totals.completed_this_week} icon="calendar" />
            <StatTile label="This month" value={totals.completed_this_month} icon="clock" />
          </View>

          <View style={styles.statsRow}>
            <StatTile label="Total km" value={distance.total_km} icon="map-pin" />
            <StatTile label="Longest trip km" value={totals.longest_trip_km} icon="trending-up" />
            <StatTile label="Avg min" value={totals.avg_trip_duration_minutes} icon="watch" />
          </View>

          <Card style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              Distance breakdown
            </Text>
            <View style={styles.kvRow}>
              <Text style={[styles.kvLabel, { color: colors.mutedForeground }]}>Tracked</Text>
              <Text style={[styles.kvValue, { color: colors.foreground }]}>
                {distance.tracked_km} km
              </Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={[styles.kvLabel, { color: colors.mutedForeground }]}>Untracked</Text>
              <Text style={[styles.kvValue, { color: colors.foreground }]}>
                {distance.untracked_km} km
              </Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={[styles.kvLabel, { color: colors.mutedForeground }]}>GPS pings</Text>
              <Text style={[styles.kvValue, { color: colors.foreground }]}>
                {totals.total_pings}
              </Text>
            </View>
          </Card>

          {transport.length > 0 ? (
            <Card style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
                Trips by transport
              </Text>
              {transport.map((t) => (
                <BarRow
                  key={t.label}
                  label={formatLabel(t.label)}
                  value={t.count}
                  max={transportMax}
                />
              ))}
            </Card>
          ) : null}

          <Card style={styles.lastSection}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              Completed — last 7 days
            </Text>
            {weekly.map((d) => {
              const day = new Date(`${d.date}T00:00:00Z`).toLocaleDateString(
                undefined,
                { weekday: "short", timeZone: "UTC" },
              );
              return <BarRow key={d.date} label={day} value={d.count} max={weeklyMax} />;
            })}
          </Card>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { paddingTop: 8, marginBottom: 20 },
  title: { fontFamily: "Inter_700Bold", fontSize: 24 },
  subtitle: { fontFamily: "Inter_400Regular", fontSize: 14, marginTop: 2 },
  statsRow: { flexDirection: "row", gap: 12, marginBottom: 12 },
  stat: { flex: 1, gap: 6, alignItems: "flex-start" },
  statValue: { fontFamily: "Inter_700Bold", fontSize: 20 },
  statLabel: { fontFamily: "Inter_400Regular", fontSize: 11 },
  section: { gap: 10, marginTop: 8 },
  lastSection: { gap: 10, marginTop: 8, marginBottom: 100 },
  sectionTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16, marginBottom: 4 },
  kvRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  kvLabel: { fontFamily: "Inter_400Regular", fontSize: 14 },
  kvValue: { fontFamily: "Inter_600SemiBold", fontSize: 14 },
  barRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  barLabel: { fontFamily: "Inter_400Regular", fontSize: 13, width: 88 },
  barTrack: { flex: 1, height: 8, borderRadius: 4, overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4 },
  barValue: { fontFamily: "Inter_600SemiBold", fontSize: 13, width: 28, textAlign: "right" },
  muted: { fontFamily: "Inter_400Regular", fontSize: 14 },
  empty: { alignItems: "center", gap: 8, paddingVertical: 16 },
  emptyTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
});
