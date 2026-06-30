import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";

type Tone = "neutral" | "primary" | "success" | "warning" | "destructive";

export function Badge({ label, tone = "neutral" }: { label: string; tone?: Tone }) {
  const colors = useColors();

  const map: Record<Tone, { bg: string; fg: string }> = {
    neutral: { bg: colors.muted, fg: colors.mutedForeground },
    primary: { bg: colors.accent, fg: colors.accentForeground },
    success: { bg: colors.success, fg: colors.successForeground },
    warning: { bg: colors.warning, fg: colors.warningForeground },
    destructive: { bg: colors.destructive, fg: colors.destructiveForeground },
  };

  const { bg, fg } = map[tone];

  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color: fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  text: { fontFamily: "Inter_600SemiBold", fontSize: 12, letterSpacing: 0.3 },
});
