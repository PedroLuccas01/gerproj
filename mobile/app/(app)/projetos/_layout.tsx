import { Stack } from "expo-router";
import { useTheme } from "../../../src/theme/ThemeContext";
import { HeaderActions } from "../../../src/ui/HeaderActions";

export default function ProjetosLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.headerBg },
        headerTintColor: colors.headerText,
        headerTitleStyle: { fontWeight: "700" },
        headerRight: () => <HeaderActions />,
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="[id]" options={{ title: "Projeto" }} />
    </Stack>
  );
}
