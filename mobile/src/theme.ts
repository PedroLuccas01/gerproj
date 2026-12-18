export type ThemeName = "light" | "dark";

export type ThemeColors = {
  navy: string;
  navyDark: string;
  page: string;
  card: string;
  line: string;
  lineSubtle: string;
  text: string;
  muted: string;
  faint: string;
  danger: string;
  success: string;
  white: string;
  headerBg: string;
  headerText: string;
  chipBg: string;
  secondaryBtn: string;
  surface2: string;
  control: string;
  brand: string;
  hover: string;
};

/** Alinhado a src/app/globals.css (:root / html.dark). */
export const lightColors: ThemeColors = {
  navy: "#163A5F",
  navyDark: "#0F2740",
  page: "#F4F7FB",
  card: "#FFFFFF",
  line: "#E2E8F0",
  lineSubtle: "#F1F5F9",
  text: "#1E293B",
  muted: "#64748B",
  faint: "#94A3B8",
  danger: "#DC2626",
  success: "#059669",
  white: "#FFFFFF",
  headerBg: "#FFFFFF",
  headerText: "#1E293B",
  chipBg: "#E8EEF5",
  secondaryBtn: "#E8EEF5",
  surface2: "#F8FAFC",
  control: "#FFFFFF",
  brand: "#2563EB",
  hover: "#F1F5F9",
};

export const darkColors: ThemeColors = {
  navy: "#F5F5F5",
  navyDark: "#000000",
  page: "#000000",
  card: "#0A0A0A",
  line: "#262626",
  lineSubtle: "#1A1A1A",
  text: "#F5F5F5",
  muted: "#A3A3A3",
  faint: "#737373",
  danger: "#F87171",
  success: "#34D399",
  white: "#FFFFFF",
  headerBg: "#0A0A0A",
  headerText: "#F5F5F5",
  chipBg: "#141414",
  secondaryBtn: "#141414",
  surface2: "#141414",
  control: "#141414",
  brand: "#3B82F6",
  hover: "#1A1A1A",
};

/** Alinhado a --radius-* do web (globals.css = 5px). */
export const radius = {
  sm: 5,
  md: 6,
  lg: 8,
  xl: 10,
  sheet: 12,
  pill: 999,
} as const;

/** Fallback estatico (login inicial / StyleSheets legados). Prefira useTheme().colors. */
export const colors = lightColors;

export function colorsFor(theme: ThemeName): ThemeColors {
  return theme === "dark" ? darkColors : lightColors;
}
