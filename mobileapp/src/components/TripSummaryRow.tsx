import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { Badge } from "@/src/components/ui/Badge";
import {
  TRANSPORT_OPTIONS,
  TRIP_STATUS_META,
  formatDateTime,
  formatDistanceKm,
  transportLabel,
} from "@/src/lib/format";
import type { TripSummaryItem } from "@/src/types";

function transportIcon(
  mode: string,
): keyof typeof MaterialCommunityIcons.glyphMap {
  const match = TRANSPORT_OPTIONS.find((o) => o.value === mode);
  return (match?.icon ??
    "map-marker") as keyof typeof MaterialCommunityIcons.glyphMap;
}

// Rich trip row showing transport, distance, source (assigned/self) and a
// View Details affordance. Used by the Trips list.
export function TripSummaryRow({ item }: { item: TripSummaryItem }) {
  const colors = useColors();
  const meta = TRIP_STATUS_META[item.status];
  return (
    <Pressable
      onPress={() => router.push(`/trip/${item.id}`)}
      style={({ pressed }) => [
        styles.tripRow,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={[styles.tripIcon, { backgroundColor: colors.accent }]}>
        <MaterialCommunityIcons
          name={transportIcon(item.mode_of_transport)}
          size={20}
          color={colors.accentForeground}
        />
      </View>
      <View style={styles.tripBody}>
        <Text
          style={[styles.tripDest, { color: colors.foreground }]}
          numberOfLines={1}
        >
          {item.destination_text || "Untitled trip"}
        </Text>
        <Text
          style={[styles.tripMeta, { color: colors.mutedForeground }]}
          numberOfLines={1}
        >
          {transportLabel(item.mode_of_transport)} ·{" "}
          {formatDistanceKm(item.distance_km)} ·{" "}
          {formatDateTime(item.started_at ?? item.created_at)}
        </Text>
        <View style={styles.tripTags}>
          <View
            style={[
              styles.sourceTag,
              {
                backgroundColor:
                  item.source === "ASSIGNED" ? colors.accent : colors.muted,
              },
            ]}
          >
            <Feather
              name={item.source === "ASSIGNED" ? "user-check" : "user"}
              size={11}
              color={
                item.source === "ASSIGNED"
                  ? colors.accentForeground
                  : colors.mutedForeground
              }
            />
            <Text
              style={[
                styles.sourceTagText,
                {
                  color:
                    item.source === "ASSIGNED"
                      ? colors.accentForeground
                      : colors.mutedForeground,
                },
              ]}
            >
              {item.source === "ASSIGNED"
                ? item.assigned_by
                  ? `By ${item.assigned_by}`
                  : "Assigned"
                : "My trip"}
            </Text>
          </View>
        </View>
      </View>
      <View style={styles.tripRight}>
        <Badge label={meta.label} tone={meta.tone} />
        <View style={styles.viewDetails}>
          <Text style={[styles.viewDetailsText, { color: colors.primary }]}>
            View
          </Text>
          <Feather name="chevron-right" size={14} color={colors.primary} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tripRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderWidth: 1,
    borderRadius: 14,
  },
  tripIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  tripBody: { flex: 1, gap: 3 },
  tripDest: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  tripMeta: { fontFamily: "Inter_400Regular", fontSize: 12 },
  tripTags: { flexDirection: "row", marginTop: 2 },
  sourceTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  sourceTagText: { fontFamily: "Inter_500Medium", fontSize: 11 },
  tripRight: { alignItems: "flex-end", gap: 8 },
  viewDetails: { flexDirection: "row", alignItems: "center", gap: 2 },
  viewDetailsText: { fontFamily: "Inter_600SemiBold", fontSize: 12 },
});
