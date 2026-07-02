import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { submitConsents } from "@/src/api/consents.api";
import { ApiError } from "@/src/api/client";
import { Button } from "@/src/components/ui/Button";
import { Card } from "@/src/components/ui/Card";
import { ConsentRow } from "@/src/components/ui/ConsentRow";
import { showAlert } from "@/src/lib/alert";
import { useAuth } from "@/src/store/auth-context";
import { useConsent } from "@/src/store/consent-context";

export default function ConsentScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { signOut, employee } = useAuth();
  const { status, refresh } = useConsent();

  const [dpdp, setDpdp] = useState(false);
  const [sim, setSim] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const intervalDays = status?.interval_days ?? 30;
  const reminderText =
    intervalDays <= 0
      ? "We'll ask again each time you sign in."
      : `We'll ask again every ${intervalDays} days.`;

  async function handleSubmit() {
    if (!dpdp || !sim) return;
    setSubmitting(true);
    try {
      await submitConsents({ dpdp, sim_tracking: sim });
      await refresh();
      // The root gate routes into the app once consent is no longer required.
    } catch (err) {
      showAlert(
        "Couldn't save consent",
        err instanceof ApiError ? err.message : "Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={[styles.iconWrap, { backgroundColor: colors.accent }]}>
            <Feather name="shield" size={26} color={colors.accentForeground} />
          </View>
          <Text style={[styles.title, { color: colors.foreground }]}>
            Consent to continue
          </Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            {employee?.name ? `Hi ${employee.name.split(" ")[0]}, before` : "Before"}{" "}
            you start tracking trips, please review and accept the following.{" "}
            {reminderText}
          </Text>
        </View>

        <Card style={styles.card}>
          <ConsentRow
            title="Data processing (DPDP)"
            description="I consent to my personal data and trip information being processed under the Digital Personal Data Protection Act for field-service operations."
            value={dpdp}
            onValueChange={setDpdp}
            variant="checkbox"
            required
          />
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <ConsentRow
            title="Location & SIM tracking"
            description="Allow my location to be tracked during active trips — including in the background and while my screen is locked, and via network/SIM-based location as a fallback when GPS is unavailable."
            value={sim}
            onValueChange={setSim}
            variant="checkbox"
            required
          />
        </Card>

        <Text style={[styles.note, { color: colors.mutedForeground }]}>
          Location is only tracked while a trip is active. Tracking continues in
          the background and while your screen is locked, shown by a persistent
          notification, and stops as soon as the trip ends. You can review your
          trips at any time.
        </Text>

        <View style={styles.actions}>
          <Button
            label="Agree & continue"
            onPress={handleSubmit}
            loading={submitting}
            disabled={!dpdp || !sim}
          />
          <Button label="Sign out" onPress={signOut} variant="ghost" />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 24 },
  header: { alignItems: "center", gap: 10 },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  title: { fontFamily: "Inter_700Bold", fontSize: 24, textAlign: "center" },
  subtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
  card: { gap: 16 },
  divider: { height: 1 },
  note: { fontFamily: "Inter_400Regular", fontSize: 13, lineHeight: 19 },
  actions: { gap: 8 },
});
