import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { Button } from "@/src/components/ui/Button";
import { Card } from "@/src/components/ui/Card";
import { ScreenContainer } from "@/src/components/ui/ScreenContainer";
import { useConsent } from "@/src/store/consent-context";
import { useAuth } from "@/src/store/auth-context";
import { showConfirm } from "@/src/lib/alert";
import { formatDateTime } from "@/src/lib/format";

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Feather.glyphMap;
  label: string;
  value: string;
}) {
  const colors = useColors();
  return (
    <View style={styles.infoRow}>
      <View style={[styles.infoIcon, { backgroundColor: colors.accent }]}>
        <Feather name={icon} size={16} color={colors.accentForeground} />
      </View>
      <View style={styles.infoBody}>
        <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>
          {label}
        </Text>
        <Text style={[styles.infoValue, { color: colors.foreground }]}>
          {value}
        </Text>
      </View>
    </View>
  );
}

export default function ProfileScreen() {
  const colors = useColors();
  const { employee, signOut } = useAuth();
  const { status: consentStatus } = useConsent();

  function confirmSignOut() {
    showConfirm("Sign out", "Are you sure you want to sign out?", {
      confirmText: "Sign out",
      destructive: true,
      onConfirm: () => void signOut(),
    });
  }

  const initials = (employee?.name ?? "?")
    .split(" ")
    .map((p) => p.charAt(0))
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <ScreenContainer scroll>
      <Text style={[styles.title, { color: colors.foreground }]}>Profile</Text>

      <Card style={styles.identity}>
        <LinearGradient
          colors={[colors.primary, "#0f172a"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.avatar}
        >
          <Text style={styles.avatarText}>{initials}</Text>
        </LinearGradient>
        <Text style={[styles.name, { color: colors.foreground }]}>
          {employee?.name ?? "—"}
        </Text>
        <Text style={[styles.phone, { color: colors.mutedForeground }]}>
          {employee?.phone_number ?? "—"}
        </Text>
      </Card>

      <Card style={styles.infoCard}>
        <InfoRow
          icon="briefcase"
          label="Branch"
          value={employee?.branch?.name ?? "—"}
        />
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <InfoRow
          icon="shield"
          label="Consent renews"
          value={
            (consentStatus?.interval_days ?? 30) <= 0
              ? "Every login"
              : `Every ${consentStatus?.interval_days ?? 30} days`
          }
        />
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <InfoRow
          icon="check-circle"
          label="DPDP consent given"
          value={formatDateTime(consentStatus?.dpdp_granted_at)}
        />
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <InfoRow
          icon="map-pin"
          label="Location consent given"
          value={formatDateTime(consentStatus?.sim_granted_at)}
        />
      </Card>

      <Button
        label="Sign out"
        variant="destructive"
        onPress={confirmSignOut}
        icon={<Feather name="log-out" size={18} color={colors.destructiveForeground} />}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 26,
    paddingTop: 8,
    marginBottom: 20,
  },
  identity: { alignItems: "center", gap: 6, marginBottom: 16, paddingVertical: 24 },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  avatarText: { fontFamily: "Inter_700Bold", fontSize: 28, color: "#ffffff" },
  name: { fontFamily: "Inter_700Bold", fontSize: 20 },
  phone: { fontFamily: "Inter_400Regular", fontSize: 15 },
  infoCard: { gap: 14, marginBottom: 24 },
  infoRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  infoIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  infoBody: { flex: 1, gap: 2 },
  infoLabel: { fontFamily: "Inter_400Regular", fontSize: 13 },
  infoValue: { fontFamily: "Inter_500Medium", fontSize: 15 },
  divider: { height: 1 },
});
