import { View, StyleSheet } from "react-native";
import { HeaderBell } from "./HeaderBell";
import { ThemeToggle } from "./ThemeToggle";
import { UserAvatar } from "./UserAvatar";

export function HeaderActions() {
  return (
    <View style={styles.row}>
      <ThemeToggle compact />
      <HeaderBell />
      <UserAvatar />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", marginRight: 6, gap: 2 },
});
