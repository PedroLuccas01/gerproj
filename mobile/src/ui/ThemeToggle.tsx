import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/ThemeContext";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme, colors, toggleTheme } = useTheme();

  if (compact) {
    return (
      <Pressable
        onPress={toggleTheme}
        style={styles.compact}
        accessibilityLabel="Alternar tema claro ou escuro"
        hitSlop={8}
      >
        <Ionicons
          name={theme === "dark" ? "sunny-outline" : "moon-outline"}
          size={20}
          color={colors.headerText}
        />
      </Pressable>
    );
  }

  return (
    <View style={[styles.group, { backgroundColor: colors.surface2 }]} accessibilityLabel="Tema">
      <Pressable
        style={[
          styles.option,
          theme === "light" && { backgroundColor: colors.card },
        ]}
        onPress={() => setTheme("light")}
      >
        <Ionicons
          name="sunny-outline"
          size={14}
          color={theme === "light" ? colors.navy : colors.muted}
        />
        <Text style={[styles.optionText, { color: theme === "light" ? colors.navy : colors.muted }]}>
          Claro
        </Text>
      </Pressable>
      <Pressable
        style={[
          styles.option,
          theme === "dark" && { backgroundColor: colors.card },
        ]}
        onPress={() => setTheme("dark")}
      >
        <Ionicons
          name="moon-outline"
          size={14}
          color={theme === "dark" ? colors.navy : colors.muted}
        />
        <Text style={[styles.optionText, { color: theme === "dark" ? colors.navy : colors.muted }]}>
          Escuro
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  compact: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 4,
  },
  group: {
    flexDirection: "row",
    borderRadius: 6,
    padding: 3,
    gap: 2,
  },
  option: {
    flex: 1,
    minHeight: 34,
    borderRadius: 5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 8,
  },
  optionText: { fontSize: 12, fontWeight: "700" },
});
