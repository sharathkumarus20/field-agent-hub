import React from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";

import { useColors } from "@/hooks/useColors";

interface TextFieldProps extends TextInputProps {
  label?: string;
  hint?: string;
  error?: string | null;
}

export function TextField({
  label,
  hint,
  error,
  style,
  ...inputProps
}: TextFieldProps) {
  const colors = useColors();

  return (
    <View style={styles.group}>
      {label ? (
        <Text style={[styles.label, { color: colors.foreground }]}>
          {label}
        </Text>
      ) : null}
      <TextInput
        placeholderTextColor={colors.mutedForeground}
        style={[
          styles.input,
          {
            backgroundColor: colors.card,
            borderColor: error ? colors.destructive : colors.border,
            color: colors.foreground,
            borderRadius: colors.radius,
          },
          style,
        ]}
        {...inputProps}
      />
      {error ? (
        <Text style={[styles.helper, { color: colors.destructive }]}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={[styles.helper, { color: colors.mutedForeground }]}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  label: { fontFamily: "Inter_500Medium", fontSize: 14 },
  input: {
    minHeight: 52,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontFamily: "Inter_400Regular",
    fontSize: 16,
  },
  helper: { fontFamily: "Inter_400Regular", fontSize: 13 },
});
