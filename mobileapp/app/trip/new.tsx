import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { ApiError } from "@/src/api/client";
import { Button } from "@/src/components/ui/Button";
import { TextField } from "@/src/components/ui/TextField";
import { useCreateTrip } from "@/src/hooks/queries";
import { TRANSPORT_OPTIONS } from "@/src/lib/format";

export default function NewTripScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const createTrip = useCreateTrip();

  const [transport, setTransport] = useState<string>(TRANSPORT_OPTIONS[2].value);
  const [destination, setDestination] = useState("");
  const [error, setError] = useState<string | null>(null);

  const canSubmit = destination.trim().length > 0 && !createTrip.isPending;

  async function handleCreate() {
    if (!canSubmit) return;
    setError(null);
    try {
      const trip = await createTrip.mutateAsync({
        mode_of_transport: transport,
        destination_text: destination.trim(),
      });
      router.replace(`/trip/${trip.id}`);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Couldn't create the trip.";
      setError(message);
      Alert.alert("Couldn't create trip", message);
    }
  }

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Text style={[styles.topTitle, { color: colors.foreground }]}>
          New trip
        </Text>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Feather name="x" size={24} color={colors.foreground} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 24 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.foreground }]}>
              Mode of transport
            </Text>
            <View style={styles.transportGrid}>
              {TRANSPORT_OPTIONS.map((option) => {
                const selected = option.value === transport;
                return (
                  <Pressable
                    key={option.value}
                    onPress={() => setTransport(option.value)}
                    style={[
                      styles.transportCard,
                      {
                        backgroundColor: selected ? colors.accent : colors.card,
                        borderColor: selected ? colors.primary : colors.border,
                        borderRadius: colors.radius + 2,
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={option.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                      size={22}
                      color={selected ? colors.primary : colors.mutedForeground}
                    />
                    <Text
                      style={[
                        styles.transportLabel,
                        {
                          color: selected ? colors.foreground : colors.mutedForeground,
                        },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <TextField
            label="Destination"
            placeholder="e.g. 12 MG Road, customer site"
            value={destination}
            onChangeText={(t) => {
              setDestination(t);
              if (error) setError(null);
            }}
            error={error}
            multiline
            style={styles.destinationInput}
          />

          <Button
            label="Create trip"
            onPress={handleCreate}
            loading={createTrip.isPending}
            disabled={!canSubmit}
          />
          <Text style={[styles.hint, { color: colors.mutedForeground }]}>
            You'll start tracking from the trip screen once you're ready to go.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  topTitle: { fontFamily: "Inter_700Bold", fontSize: 20 },
  content: { paddingHorizontal: 20, paddingTop: 12, gap: 24 },
  section: { gap: 12 },
  label: { fontFamily: "Inter_500Medium", fontSize: 14 },
  transportGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  transportCard: {
    width: "47%",
    flexGrow: 1,
    gap: 8,
    padding: 16,
    borderWidth: 1.5,
  },
  transportLabel: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  destinationInput: { minHeight: 80, paddingTop: 14, textAlignVertical: "top" },
  hint: { fontFamily: "Inter_400Regular", fontSize: 13, textAlign: "center" },
});
