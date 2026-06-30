import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";
import { requestOtp, verifyOtp } from "@/src/api/auth.api";
import { ApiError } from "@/src/api/client";
import { Button } from "@/src/components/ui/Button";
import { ScreenContainer } from "@/src/components/ui/ScreenContainer";
import { TextField } from "@/src/components/ui/TextField";
import { useAuth } from "@/src/store/auth-context";

export default function VerifyScreen() {
  const colors = useColors();
  const { signIn } = useAuth();
  const params = useLocalSearchParams<{ phone?: string; devOtp?: string }>();
  const phone = params.phone ?? "";

  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [devOtp, setDevOtp] = useState(params.devOtp ?? "");

  const canSubmit = code.trim().length >= 4 && !submitting;

  async function handleVerify() {
    if (!canSubmit) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await verifyOtp(phone, code.trim());
      await signIn(res.access_token, res.employee);
      // Navigation gate (root layout) takes over once auth state flips.
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          err.status === 400 || err.status === 401
            ? "That code is incorrect or has expired."
            : err.message,
        );
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setResending(true);
    setError(null);
    try {
      const res = await requestOtp(phone);
      setDevOtp(res.dev_otp ?? "");
      setCode("");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn't resend the code.",
      );
    } finally {
      setResending(false);
    }
  }

  return (
    <ScreenContainer>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.content}>
          <Pressable onPress={() => router.back()} style={styles.back} hitSlop={10}>
            <Feather name="arrow-left" size={22} color={colors.foreground} />
          </Pressable>

          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.foreground }]}>
              Enter the code
            </Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              We sent a verification code to{" "}
              <Text style={{ color: colors.foreground }}>{phone}</Text>.
            </Text>
          </View>

          {devOtp ? (
            <View
              style={[
                styles.devHint,
                { backgroundColor: colors.accent, borderColor: colors.border },
              ]}
            >
              <Feather name="info" size={15} color={colors.accentForeground} />
              <Text style={[styles.devHintText, { color: colors.accentForeground }]}>
                Development code: {devOtp}
              </Text>
            </View>
          ) : null}

          <View style={styles.form}>
            <TextField
              label="Verification code"
              placeholder="000000"
              value={code}
              onChangeText={(t) => {
                setCode(t.replace(/[^\d]/g, ""));
                if (error) setError(null);
              }}
              keyboardType="number-pad"
              maxLength={6}
              autoFocus
              textContentType="oneTimeCode"
              error={error}
              onSubmitEditing={handleVerify}
              returnKeyType="done"
              style={styles.codeInput}
            />
            <Button
              label="Verify & continue"
              onPress={handleVerify}
              loading={submitting}
              disabled={!canSubmit}
            />
            <Button
              label={resending ? "Sending…" : "Resend code"}
              onPress={handleResend}
              variant="ghost"
              loading={resending}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flex: 1, justifyContent: "center", gap: 24, paddingBottom: 40 },
  back: { position: "absolute", top: 8, left: 0, padding: 4 },
  header: { gap: 8 },
  title: { fontFamily: "Inter_700Bold", fontSize: 26 },
  subtitle: { fontFamily: "Inter_400Regular", fontSize: 15, lineHeight: 22 },
  devHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  devHintText: { fontFamily: "Inter_500Medium", fontSize: 14 },
  form: { gap: 12 },
  codeInput: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 22,
    letterSpacing: 8,
    textAlign: "center",
  },
});
