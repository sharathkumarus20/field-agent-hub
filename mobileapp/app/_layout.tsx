import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ErrorBoundary } from "@/components/ErrorBoundary";
// Registers the background location TaskManager task at app boot so the OS can
// route headless (app-killed) location invocations to it.
import "@/src/lib/background-location";
import { ErrorScreen } from "@/src/components/ui/ErrorScreen";
import { LoadingScreen } from "@/src/components/ui/LoadingScreen";
import { AuthProvider, useAuth } from "@/src/store/auth-context";
import { selectConsentGate } from "@/src/store/consent-gate";
import { ConsentProvider, useConsent } from "@/src/store/consent-context";

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15000 },
  },
});

function RootNavigator() {
  const { status } = useAuth();
  const { phase: consentPhase, required, refresh } = useConsent();

  const gate = selectConsentGate({
    authStatus: status,
    consentPhase,
    consentRequired: required,
  });

  // While auth resolves, or while a signed-in user's consent status is still
  // being fetched, show a spinner — never fall through to the app gate.
  if (gate === "loading") {
    return <LoadingScreen />;
  }

  // Fail-closed: if we could not confirm consent status, do NOT enter the app.
  if (gate === "error") {
    return (
      <ErrorScreen
        message="We couldn't check your consent status. Please check your connection and try again."
        onRetry={() => void refresh()}
      />
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={gate === "auth"}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected guard={gate === "consent"}>
        <Stack.Screen name="(consent)" />
      </Stack.Protected>

      <Stack.Protected guard={gate === "app"}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="trip/new" options={{ presentation: "modal" }} />
        <Stack.Screen name="trip/[id]" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    ...MaterialCommunityIcons.font,
    ...Feather.font,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <KeyboardProvider>
              <AuthProvider>
                <ConsentProvider>
                  <StatusBar style="auto" />
                  <RootNavigator />
                </ConsentProvider>
              </AuthProvider>
            </KeyboardProvider>
          </GestureHandlerRootView>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
