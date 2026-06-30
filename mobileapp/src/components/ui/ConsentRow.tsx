import { Feather } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";

interface ConsentRowProps {
  title: string;
  description: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  variant?: "checkbox" | "switch";
  required?: boolean;
}

/**
 * A single consent line with a title, explanation, and a control. `checkbox`
 * is used for mandatory consent (DPDP); `switch` for optional (SIM tracking).
 */
export function ConsentRow({
  title,
  description,
  value,
  onValueChange,
  variant = "checkbox",
  required = false,
}: ConsentRowProps) {
  const colors = useColors();

  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      style={styles.row}
      accessibilityRole={variant === "switch" ? "switch" : "checkbox"}
      accessibilityState={{ checked: value }}
    >
      {variant === "checkbox" ? (
        <View
          style={[
            styles.box,
            {
              borderColor: value ? colors.primary : colors.border,
              backgroundColor: value ? colors.primary : "transparent",
              borderRadius: 6,
            },
          ]}
        >
          {value ? (
            <Feather name="check" size={16} color={colors.primaryForeground} />
          ) : null}
        </View>
      ) : null}

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.foreground }]}>
            {title}
          </Text>
          {required ? (
            <Text style={[styles.required, { color: colors.destructive }]}>
              Required
            </Text>
          ) : null}
        </View>
        <Text style={[styles.description, { color: colors.mutedForeground }]}>
          {description}
        </Text>
      </View>

      {variant === "switch" ? (
        <Switch
          value={value}
          onValueChange={onValueChange}
          trackColor={{ false: colors.border, true: colors.primary }}
          thumbColor="#ffffff"
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  box: {
    width: 24,
    height: 24,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  body: { flex: 1, gap: 4 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontFamily: "Inter_600SemiBold", fontSize: 16 },
  required: { fontFamily: "Inter_500Medium", fontSize: 12 },
  description: { fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 20 },
});
