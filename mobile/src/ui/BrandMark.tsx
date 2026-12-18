import { Image, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/ThemeContext";

export function BrandMark({
  inverted = false,
  onLight = false,
  size = "md",
  showLogo = true,
}: {
  inverted?: boolean;
  onLight?: boolean;
  size?: "md" | "lg";
  showLogo?: boolean;
}) {
  const { colors, theme } = useTheme();
  const titleSize = size === "lg" ? 18 : 13;
  const sloganSize = size === "lg" ? 13 : 11;
  const logoSize = size === "lg" ? 40 : 24;

  let titleColor = colors.text;
  let sloganColor = colors.muted;
  if (inverted) {
    titleColor = colors.white;
    sloganColor = "rgba(255,255,255,0.75)";
  } else if (onLight) {
    titleColor = "#0F172A";
    sloganColor = "#64748B";
  } else if (theme === "dark") {
    titleColor = colors.navy;
    sloganColor = colors.muted;
  }

  return (
    <View style={styles.wrap}>
      {showLogo ? (
        <Image
          source={require("../../assets/capsula-icon.png")}
          style={{ width: logoSize, height: logoSize, marginBottom: size === "lg" ? 8 : 4 }}
          resizeMode="contain"
          accessibilityLabel="Capsula Tecnologia"
        />
      ) : null}
      <Text style={[styles.title, { fontSize: titleSize, color: titleColor }]}>CAPSULA</Text>
      <Text
        style={[
          styles.slogan,
          { fontSize: sloganSize, color: sloganColor, marginTop: size === "lg" ? 6 : 4 },
        ]}
      >
        Tecnologia
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { minWidth: 0, alignItems: "flex-start" },
  title: {
    fontWeight: "800",
    letterSpacing: 2.2,
    textTransform: "uppercase",
  },
  slogan: {
    fontWeight: "500",
    fontStyle: "italic",
    letterSpacing: 0.4,
  },
});
