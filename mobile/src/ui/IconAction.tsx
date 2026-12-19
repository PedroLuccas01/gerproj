import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { radius } from "../theme";
import { useTheme } from "../theme/ThemeContext";

type Variant = "primary" | "secondary" | "danger" | "ghost";

const ICONS = {
  add: "add",
  edit: "pencil-outline",
  delete: "trash-outline",
  play: "play-outline",
  stop: "stop-circle-outline",
  hide: "eye-off-outline",
  show: "eye-outline",
  adminOn: "shield-checkmark-outline",
  adminOff: "shield-outline",
  reject: "close-outline",
  filter: "calendar-outline",
  share: "share-outline",
  revoke: "ban-outline",
  check: "checkmark-outline",
  comment: "chatbubble-outline",
  branch: "git-branch-outline",
  locate: "locate-outline",
} as const;

export type IconActionName = keyof typeof ICONS;

export function IconAction({
  name,
  label,
  onPress,
  variant = "secondary",
  disabled,
  style,
}: {
  name: IconActionName;
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, theme } = useTheme();

  const bg =
    variant === "primary"
      ? colors.brand
      : variant === "danger"
        ? theme === "dark"
          ? "rgba(220,38,38,0.22)"
          : "#FEE2E2"
        : variant === "ghost"
          ? "transparent"
          : theme === "dark"
            ? "rgba(255,255,255,0.10)"
            : colors.secondaryBtn;

  const fg =
    variant === "primary"
      ? colors.white
      : variant === "danger"
        ? colors.danger
        : colors.navy;

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.btn,
        { backgroundColor: bg, opacity: disabled ? 0.55 : 1 },
        style,
      ]}
      hitSlop={4}
    >
      <Ionicons name={ICONS[name]} size={18} color={fg} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
});
