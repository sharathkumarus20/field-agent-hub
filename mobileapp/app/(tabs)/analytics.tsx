import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { DateRangePickerModal } from "@/src/components/DateRangePickerModal";
import { Card } from "@/src/components/ui/Card";
import { FilterChip } from "@/src/components/ui/FilterChip";
import { ScreenContainer } from "@/src/components/ui/ScreenContainer";
import { useMyOverview } from "@/src/hooks/queries";
import {
  DATE_PRESETS,
  type DatePresetKey,
  customRange,
  formatRangeLabel,
  presetRange,
} from "@/src/lib/date-range";
import { useAuth } from "@/src/store/auth-context";

// ---- Small presentational building blocks ----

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
      <View style={[styles.statIcon, { backgroundColor: colors.accent }]}>
        <Feather name={icon} size={16} color={colors.accentForeground} />
      </View>
      <Text style={[styles.statValue, { color: colors.foreground }]}>
        {value}
      </Text>
      <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
        {label}
      </Text>
    </Card>
  );
}

function MetricRow({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: keyof typeof Feather.glyphMap;
}) {
  const colors = useColors();
  return (
    <View style={styles.metricRow}>
      <View style={styles.metricLeft}>
        <Feather name={icon} size={15} color={colors.mutedForeground} />
        <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>
          {label}
        </Text>
      </View>
      <Text style={[styles.metricValue, { color: colors.foreground }]}>
        {value}
      </Text>
    </View>
  );
}

function SplitColumn({
  title,
  icon,
  tone,
  rows,
}: {
  title: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  tone: string;
  rows: { label: string; value: number }[];
}) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.splitCol,
        { backgroundColor: colors.muted, borderColor: colors.border },
      ]}
    >
      <View style={styles.splitHeader}>
        <MaterialCommunityIcons name={icon} size={18} color={tone} />
        <Text style={[styles.splitTitle, { color: colors.foreground }]}>
          {title}
        </Text>
      </View>
      {rows.map((r) => (
        <View key={r.label} style={styles.splitRow}>
          <Text style={[styles.splitLabel, { color: colors.mutedForeground }]}>
            {r.label}
          </Text>
          <Text style={[styles.splitValue, { color: colors.foreground }]}>
            {r.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

// ---- Screen ----

export default function AnalyticsScreen() {
  const colors = useColors();
  const { employee } = useAuth();

  const [preset, setPreset] = useState<DatePresetKey>("all");
  const [customFrom, setCustomFrom] = useState<Date | null>(null);
  const [customTo, setCustomTo] = useState<Date | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const range = useMemo(() => {
    if (preset === "custom") {
      return customFrom && customTo ? customRange(customFrom, customTo) : {};
    }
    return presetRange(preset);
  }, [preset, customFrom, customTo]);

  const { data, isLoading, refetch, isRefetching } = useMyOverview(range);

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const totals = data?.totals;
  const distance = data?.distance;
  const performance = data?.performance;
  const assigned = data?.assigned;
  const myTrips = data?.my_trips;

  const handlePreset = (key: DatePresetKey) => {
    if (key === "custom") {
      setPickerOpen(true);
      return;
    }
    setPreset(key);
  };

  const presetLabel = (key: DatePresetKey, label: string) => {
    if (key === "custom" && preset === "custom" && customFrom && customTo) {
      return formatRangeLabel(customFrom, customTo);
    }
    return label;
  };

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
          Analytics
        </Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          {employee?.name
            ? `Productivity overview, ${employee.name}`
            : "Your productivity overview"}
        </Text>
      </View>

      {/* Date presets */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={styles.chipScroll}
      >
        {DATE_PRESETS.map((p) => (
          <FilterChip
            key={p.key}
            label={presetLabel(p.key, p.label)}
            active={preset === p.key}
            onPress={() => handlePreset(p.key)}
          />
        ))}
      </ScrollView>

      {isLoading && !data ? (
        <Text style={[styles.muted, { color: colors.mutedForeground }]}>
          Loading analytics…
        </Text>
      ) : !totals || !distance || !performance ? (
        <Card>
          <View style={styles.empty}>
            <Feather
              name="bar-chart-2"
              size={26}
              color={colors.mutedForeground}
            />
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              No data yet
            </Text>
            <Text style={[styles.muted, { color: colors.mutedForeground }]}>
              No trips in this period. Try a wider date range.
            </Text>
          </View>
        </Card>
      ) : (
        <>
          {/* KPI tiles */}
          <View style={styles.statsRow}>
            <StatTile label="Total trips" value={totals.total_trips} icon="map" />
            <StatTile
              label="Active"
              value={totals.trips_active}
              icon="navigation"
            />
            <StatTile
              label="Completed"
              value={totals.trips_completed}
              icon="check-circle"
            />
          </View>
          <View style={styles.statsRow}>
            <StatTile label="Today" value={totals.today_trips} icon="sun" />
            <StatTile
              label="Total km"
              value={distance.total_km}
              icon="map-pin"
            />
            <StatTile
              label="Avg min"
              value={totals.avg_trip_duration_minutes}
              icon="watch"
            />
          </View>

          {/* Distance breakdown */}
          <Card style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              Distance breakdown
            </Text>
            <View style={styles.kvRow}>
              <View style={styles.kvLeft}>
                <View
                  style={[styles.dot, { backgroundColor: colors.tracked }]}
                />
                <Text style={[styles.kvLabel, { color: colors.mutedForeground }]}>
                  Tracked
                </Text>
              </View>
              <Text style={[styles.kvValue, { color: colors.foreground }]}>
                {distance.tracked_km} km
              </Text>
            </View>
            <View style={styles.kvRow}>
              <View style={styles.kvLeft}>
                <View
                  style={[styles.dot, { backgroundColor: colors.untracked }]}
                />
                <Text style={[styles.kvLabel, { color: colors.mutedForeground }]}>
                  Untracked
                </Text>
              </View>
              <Text style={[styles.kvValue, { color: colors.foreground }]}>
                {distance.untracked_km} km
              </Text>
            </View>
            <View style={styles.kvRow}>
              <View style={styles.kvLeft}>
                <Feather
                  name="radio"
                  size={13}
                  color={colors.mutedForeground}
                />
                <Text style={[styles.kvLabel, { color: colors.mutedForeground }]}>
                  GPS pings
                </Text>
              </View>
              <Text style={[styles.kvValue, { color: colors.foreground }]}>
                {totals.total_pings}
              </Text>
            </View>
          </Card>

          {/* Assigned vs My Trips split */}
          <Card style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              Assigned vs My Trips
            </Text>
            <View style={styles.splitRowWrap}>
              <SplitColumn
                title={`Assigned (${assigned?.total ?? 0})`}
                icon="account-arrow-right"
                tone={colors.primary}
                rows={[
                  { label: "Pending", value: assigned?.pending ?? 0 },
                  { label: "Accepted", value: assigned?.accepted ?? 0 },
                  { label: "Active", value: assigned?.active ?? 0 },
                  { label: "Completed", value: assigned?.completed ?? 0 },
                  { label: "Cancelled", value: assigned?.cancelled ?? 0 },
                ]}
              />
              <SplitColumn
                title={`My Trips (${myTrips?.total ?? 0})`}
                icon="account"
                tone={colors.success}
                rows={[
                  { label: "Active", value: myTrips?.active ?? 0 },
                  { label: "Completed", value: myTrips?.completed ?? 0 },
                  { label: "Cancelled", value: myTrips?.cancelled ?? 0 },
                ]}
              />
            </View>
          </Card>

          {/* Performance summary */}
          <Card style={styles.lastSection}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              Performance summary
            </Text>
            <MetricRow
              label="Total distance"
              value={`${performance.total_distance_km} km`}
              icon="map-pin"
            />
            <MetricRow
              label="Total travel time"
              value={`${Math.round(performance.total_travel_minutes)} min`}
              icon="clock"
            />
            <MetricRow
              label="Avg distance / trip"
              value={`${performance.avg_distance_km} km`}
              icon="trending-up"
            />
            <MetricRow
              label="Avg duration / trip"
              value={`${performance.avg_duration_minutes} min`}
              icon="watch"
            />
            <MetricRow
              label="Tracking accuracy"
              value={`${performance.tracking_accuracy_pct}%`}
              icon="target"
            />
            <MetricRow
              label="Tracked share"
              value={`${performance.tracked_pct}%`}
              icon="check"
            />
            <MetricRow
              label="Untracked share"
              value={`${performance.untracked_pct}%`}
              icon="alert-triangle"
            />
          </Card>
        </>
      )}

      <DateRangePickerModal
        visible={pickerOpen}
        initialFrom={customFrom}
        initialTo={customTo}
        onClose={() => setPickerOpen(false)}
        onApply={(from, to) => {
          setCustomFrom(from);
          setCustomTo(to);
          setPreset("custom");
          setPickerOpen(false);
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { paddingTop: 8, marginBottom: 16 },
  title: { fontFamily: "Inter_700Bold", fontSize: 24 },
  subtitle: { fontFamily: "Inter_400Regular", fontSize: 14, marginTop: 2 },

  chipScroll: { marginBottom: 14, marginHorizontal: -16 },
  chipRow: { gap: 8, paddingHorizontal: 16 },

  statsRow: { flexDirection: "row", gap: 12, marginBottom: 12 },
  stat: { flex: 1, gap: 6, alignItems: "flex-start" },
  statIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  statValue: { fontFamily: "Inter_700Bold", fontSize: 20 },
  statLabel: { fontFamily: "Inter_400Regular", fontSize: 11 },

  section: { gap: 10, marginTop: 4, marginBottom: 4 },
  lastSection: { gap: 10, marginTop: 4, marginBottom: 100 },
  sectionTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    marginBottom: 2,
  },

  kvRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  kvLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  kvLabel: { fontFamily: "Inter_400Regular", fontSize: 14 },
  kvValue: { fontFamily: "Inter_600SemiBold", fontSize: 14 },

  splitRowWrap: { flexDirection: "row", gap: 12 },
  splitCol: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  splitHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 2,
  },
  splitTitle: { fontFamily: "Inter_600SemiBold", fontSize: 13 },
  splitRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  splitLabel: { fontFamily: "Inter_400Regular", fontSize: 13 },
  splitValue: { fontFamily: "Inter_600SemiBold", fontSize: 13 },

  metricRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  metricLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  metricLabel: { fontFamily: "Inter_400Regular", fontSize: 14 },
  metricValue: { fontFamily: "Inter_600SemiBold", fontSize: 14 },

  muted: { fontFamily: "Inter_400Regular", fontSize: 14 },
  empty: { alignItems: "center", gap: 8, paddingVertical: 16 },
  emptyTitle: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
});
