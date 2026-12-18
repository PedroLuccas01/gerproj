import { useEffect, useRef, type ReactNode } from "react";
import { Animated, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "../theme/ThemeContext";

export function useLatePulse(active: boolean) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 850,
          useNativeDriver: false,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 850,
          useNativeDriver: false,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, pulse]);

  return pulse;
}

export function LateCard({
  active,
  children,
  style,
}: {
  active: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, theme } = useTheme();
  const pulse = useLatePulse(active);

  const backgroundColor = active
    ? pulse.interpolate({
        inputRange: [0, 1],
        outputRange:
          theme === "dark"
            ? ["rgba(239,68,68,0.10)", "rgba(239,68,68,0.24)"]
            : ["rgba(239,68,68,0.08)", "rgba(239,68,68,0.18)"],
      })
    : colors.card;

  return (
    <Animated.View
      style={[
        styles.base,
        { backgroundColor: colors.card, borderColor: colors.line },
        style,
        active && {
          backgroundColor,
          borderColor: "#F87171",
          borderLeftWidth: 3,
          borderLeftColor: "#EF4444",
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export function LateBadge({
  active,
  label,
}: {
  active: boolean;
  label: string;
}) {
  const beat = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!active) {
      beat.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(beat, {
          toValue: 0.45,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(beat, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, beat]);

  if (!active) return null;

  return (
    <Animated.View
      style={[
        styles.badge,
        {
          opacity: beat,
          transform: [
            {
              scale: beat.interpolate({
                inputRange: [0.45, 1],
                outputRange: [1.12, 1],
              }),
            },
          ],
        },
      ]}
    >
      <Text style={styles.badgeText}>{label}</Text>
    </Animated.View>
  );
}

export function LateMetricShell({
  active,
  children,
  style,
}: {
  active: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const pulse = useLatePulse(active);
  const backgroundColor = active
    ? pulse.interpolate({
        inputRange: [0, 1],
        outputRange: ["rgba(239,68,68,0.12)", "rgba(239,68,68,0.28)"],
      })
    : undefined;

  if (!active) {
    return <View style={style}>{children}</View>;
  }

  return (
    <Animated.View
      style={[
        style,
        {
          backgroundColor,
          borderColor: "#F87171",
          borderWidth: 1,
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 14,
    gap: 6,
    overflow: "hidden",
  },
  badge: {
    alignSelf: "flex-start",
    marginTop: 2,
    backgroundColor: "#DC2626",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
});
