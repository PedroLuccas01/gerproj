import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ActivityIndicator, Image, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { AuthProvider, useAuth } from "../src/auth/AuthContext";
import { ThemeProvider, useTheme } from "../src/theme/ThemeContext";

function AuthGate({ children }: { children: React.ReactNode }) {
  const { hydrated, user } = useAuth();
  const { colors } = useTheme();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!hydrated) return;
    const onLogin = segments[0] === "login";
    if (!user && !onLogin) {
      router.replace("/login");
      return;
    }
    if (user && onLogin) {
      router.replace("/");
    }
  }, [hydrated, user, segments, router]);

  if (!hydrated) {
    return (
      <View style={[styles.boot, { backgroundColor: colors.white }]}>
        <Image
          source={require("../assets/capsula-icon-light.png")}
          style={styles.bootLogo}
          resizeMode="contain"
          accessibilityLabel="Capsula Tecnologia"
        />
        <ActivityIndicator size="small" color={colors.brand} style={{ marginTop: 20 }} />
      </View>
    );
  }

  return <>{children}</>;
}

function RootStack() {
  const { theme, colors } = useTheme();
  return (
    <>
      <StatusBar style={theme === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.page },
        }}
      >
        <Stack.Screen name="login" />
        <Stack.Screen name="(app)" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider>
        <AuthProvider>
          <AuthGate>
            <RootStack />
          </AuthGate>
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  boot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  bootLogo: {
    width: 96,
    height: 96,
  },
});
