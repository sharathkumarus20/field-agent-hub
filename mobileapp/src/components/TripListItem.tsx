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
  transportLabel,
} from "@/src/lib/format";
import type { Trip } from "@/src/types";

function transportIcon(
  mode: string,
): keyof typeof MaterialCommunityIcons.glyphMap {
  const match = TRANSPORT_OPTIONS.find((o) => o.value === mode);
  return (match?.icon ??
    "map-marker") as keyof typeof MaterialCommunityIcons.glyphMap;
}

export function TripListItem({ trip }: { trip: Trip }) {
  const colors = useColors();
  const meta = TRIP_STATUS_META[trip.status];

  return (
    <Pressable
      onPress={() => router.push(`/trip/${trip.id}`)}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderRadius: colors.radius + 4,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: colors.accent }]}>
        <MaterialCommunityIcons
          name={transportIcon(trip.mode_of_transport)}
          size={20}
          color={colors.accentForeground}
        />
      </View>

      <View style={styles.body}>
        <Text
          style={[styles.destination, { color: colors.foreground }]}
          numberOfLines={1}
        >
          {trip.destination_text || "Untitled trip"}
        </Text>
        <Text style={[styles.meta, { color: colors.mutedForeground }]}>
          {transportLabel(trip.mode_of_transport)} ·{" "}
          {formatDateTime(trip.started_at ?? trip.created_at)}
        </Text>
      </View>

      <View style={styles.right}>
        <Badge label={meta.label} tone={meta.tone} />
        <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderWidth: 1,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, gap: 3 },
  destination: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  meta: { fontFamily: "Inter_400Regular", fontSize: 13 },
  right: { alignItems: "flex-end", gap: 6 },
});
