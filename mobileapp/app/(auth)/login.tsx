import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { requestOtp } from "@/src/api/auth.api";
import { ApiError } from "@/src/api/client";
import { Button } from "@/src/components/ui/Button";
import { ScreenContainer } from "@/src/components/ui/ScreenContainer";
import { TextField } from "@/src/components/ui/TextField";
import { env } from "@/src/lib/env";

export default function LoginScreen() {
  const colors = useColors();
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const normalized = `+91${phone}`;
  const canSubmit = phone.length === 10 && !submitting;

  async function handleSubmit() {
    if (!canSubmit) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await requestOtp(normalized);
      router.push({
        pathname: "/(auth)/verify",
        params: {
          phone: normalized,
          devOtp: res.dev_otp ?? "",
        },
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setError(
          "This number isn't registered. Ask your administrator to add you.",
        );
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.content}>
          <View style={styles.brand}>
            <LinearGradient
              colors={[colors.primary, "#0f172a"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logo}
            >
              <Feather name="map-pin" size={30} color="#ffffff" />
            </LinearGradient>
            <Text style={[styles.title, { color: colors.foreground }]}>
              {env.appName}
            </Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              Sign in with your registered work number to start your field
              trips.
            </Text>
          </View>

          <View style={styles.form}>
            <TextField
              label="Mobile number"
              prefix="+91"
              placeholder="98xxxxxxxx"
              value={phone}
              onChangeText={(t) => {
                setPhone(t.replace(/\D/g, "").slice(-10));
                if (error) setError(null);
              }}
              keyboardType="number-pad"
              maxLength={10}
              autoComplete="tel"
              textContentType="telephoneNumber"
              autoFocus
              hint="Enter your 10-digit mobile number."
              error={error}
              onSubmitEditing={handleSubmit}
              returnKeyType="send"
            />
            <Button
              label="Send code"
              onPress={handleSubmit}
              loading={submitting}
              disabled={!canSubmit}
            />
          </View>

          <Text style={[styles.legal, { color: colors.mutedForeground }]}>
            Only employees provisioned by an administrator can sign in.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flex: 1, justifyContent: "center", gap: 36, paddingBottom: 40 },
  brand: { alignItems: "center", gap: 12 },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  title: { fontFamily: "Inter_700Bold", fontSize: 26 },
  subtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
    paddingHorizontal: 12,
  },
  form: { gap: 16 },
  legal: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    textAlign: "center",
  },
});
