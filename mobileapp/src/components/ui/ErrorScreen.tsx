import { Feather } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { Button } from "@/src/components/ui/Button";

interface ErrorScreenProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorScreen({ message, onRetry, retryLabel }: ErrorScreenProps) {
  const colors = useColors();
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.iconWrap, { backgroundColor: colors.accent }]}>
        <Feather name="wifi-off" size={26} color={colors.accentForeground} />
      </View>
      <Text style={[styles.text, { color: colors.foreground }]}>{message}</Text>
      {onRetry ? (
        <Button
          label={retryLabel ?? "Try again"}
          onPress={onRetry}
          fullWidth={false}
          icon={<Feather name="refresh-cw" size={16} color={colors.primaryForeground} />}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 16,
  },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
});
