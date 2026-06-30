import React from "react";
import {
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewProps,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";

interface ScreenContainerProps {
  children: React.ReactNode;
  scroll?: boolean;
  edges?: { top?: boolean; bottom?: boolean };
  contentStyle?: ViewStyle;
  refreshControl?: ScrollViewProps["refreshControl"];
}

/**
 * Safe-area aware page wrapper. Applies the app background and respects the
 * device notch / home indicator. Set `scroll` for scrollable content.
 */
export function ScreenContainer({
  children,
  scroll = false,
  edges,
  contentStyle,
  refreshControl,
}: ScreenContainerProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  const padTop = edges?.top === false ? 0 : insets.top;
  const padBottom = edges?.bottom === false ? 0 : insets.bottom;

  const body = (
    <View
      style={[
        styles.inner,
        { paddingTop: padTop, paddingBottom: padBottom },
        contentStyle,
      ]}
    >
      {children}
    </View>
  );

  if (scroll) {
    return (
      <ScrollView
        style={[styles.flex, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
      >
        {body}
      </ScrollView>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  inner: { flex: 1, paddingHorizontal: 20 },
});
