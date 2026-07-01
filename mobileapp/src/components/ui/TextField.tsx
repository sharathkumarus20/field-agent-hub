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
  prefix?: string;
}

export function TextField({
  label,
  hint,
  error,
  style,
  prefix,
  ...inputProps
}: TextFieldProps) {
  const colors = useColors();
  const borderColor = error ? colors.destructive : colors.border;

  return (
    <View style={styles.group}>
      {label ? (
        <Text style={[styles.label, { color: colors.foreground }]}>
          {label}
        </Text>
      ) : null}
      {prefix ? (
        <View
          style={[
            styles.row,
            {
              backgroundColor: colors.card,
              borderColor,
              borderRadius: colors.radius,
            },
          ]}
        >
          <Text style={[styles.prefix, { color: colors.foreground }]}>
            {prefix}
          </Text>
          <TextInput
            placeholderTextColor={colors.mutedForeground}
            style={[styles.rowInput, { color: colors.foreground }, style]}
            {...inputProps}
          />
        </View>
      ) : (
        <TextInput
          placeholderTextColor={colors.mutedForeground}
          style={[
            styles.input,
            {
              backgroundColor: colors.card,
              borderColor,
              color: colors.foreground,
              borderRadius: colors.radius,
            },
            style,
          ]}
          {...inputProps}
        />
      )}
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
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 52,
    borderWidth: 1,
    paddingHorizontal: 16,
  },
  prefix: {
    fontFamily: "Inter_500Medium",
    fontSize: 16,
    marginRight: 8,
  },
  rowInput: {
    flex: 1,
    minHeight: 52,
    fontFamily: "Inter_400Regular",
    fontSize: 16,
  },
  helper: { fontFamily: "Inter_400Regular", fontSize: 13 },
});
