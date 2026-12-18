import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useNotificationsContext } from "../notifications/NotificationsContext";
import { useTheme } from "../theme/ThemeContext";

export function HeaderBell() {
  const router = useRouter();
  const { count } = useNotificationsContext();
  const { colors } = useTheme();

  return (
    <Pressable
      accessibilityLabel="Notificacoes"
      onPress={() => router.push("/notificacoes" as never)}
      style={styles.wrap}
      hitSlop={8}
    >
      <Ionicons name="notifications-outline" size={22} color={colors.headerText} />
      {count > 0 ? (
        <View style={[styles.badge, { backgroundColor: colors.danger, borderColor: colors.headerBg }]}>
          <Text style={[styles.badgeText, { color: colors.white }]}>
            {count > 99 ? "99+" : String(count)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginRight: 8,
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: 2,
    right: 0,
    minWidth: 16,
    height: 16,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
    borderWidth: 1.5,
  },
  badgeText: { fontSize: 9, fontWeight: "800" },
});
