import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ErrorScreen } from "@/src/components/ui/ErrorScreen";
import { LoadingScreen } from "@/src/components/ui/LoadingScreen";
import { AuthProvider, useAuth } from "@/src/store/auth-context";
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

  const signedIn = status === "signed-in";

  // While auth resolves, or while a signed-in user's consent status is still
  // being fetched, show a spinner — never fall through to the app gate.
  const resolving =
    status === "loading" ||
    (signedIn && (consentPhase === "loading" || consentPhase === "idle"));

  if (resolving) {
    return <LoadingScreen />;
  }

  // Fail-closed: if we could not confirm consent status, do NOT enter the app.
  if (signedIn && consentPhase === "error") {
    return (
      <ErrorScreen
        message="We couldn't check your consent status. Please check your connection and try again."
        onRetry={() => void refresh()}
      />
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected guard={signedIn && required}>
        <Stack.Screen name="(consent)" />
      </Stack.Protected>

      <Stack.Protected guard={signedIn && !required}>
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
