import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { ThemeColors } from "../theme";
import { useTheme } from "../theme/ThemeContext";

export function StatusBarRow({
  label,
  value,
  total,
  color,
}: {
  label: string;
  value: number;
  total: number;
  color: string;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <View style={styles.statusBlock}>
      <View style={styles.statusRow}>
        <Text style={styles.statusLabel}>{label}</Text>
        <Text style={styles.statusValue}>
          {value} ({pct}%)
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

export function MetricCard({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "danger" | "info";
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const valueColor =
    tone === "danger" ? colors.danger : tone === "info" ? colors.brand : colors.navy;
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, { color: valueColor }]}>{value}</Text>
    </View>
  );
}

export function ColumnChart({
  items,
}: {
  items: { id: string; label: string; value: number; tone?: "good" | "bad" }[];
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <View style={styles.columnWrap}>
      <View style={styles.columnRow}>
        {items.map((item) => {
          const height = Math.max(8, Math.round((item.value / max) * 120));
          return (
            <View key={item.id} style={styles.columnItem}>
              <Text style={styles.columnValue}>{item.value}</Text>
              <View
                style={[
                  styles.columnBar,
                  {
                    height,
                    backgroundColor: item.tone === "bad" ? colors.danger : colors.brand,
                  },
                ]}
              />
              <Text style={styles.columnLabel} numberOfLines={2}>
                {item.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function MonthBars({
  items,
}: {
  items: { id: string; label: string; income: number; expense: number }[];
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const max = Math.max(1, ...items.flatMap((item) => [item.income, item.expense]));
  return (
    <View style={styles.monthWrap}>
      {items.map((item) => (
        <View key={item.id} style={styles.monthRow}>
          <Text style={styles.monthLabel}>{item.label}</Text>
          <View style={styles.monthBars}>
            <View style={styles.monthBarBlock}>
              <View
                style={[
                  styles.monthFillIn,
                  { width: `${Math.round((item.income / max) * 100)}%` },
                ]}
              />
            </View>
            <View style={styles.monthBarBlock}>
              <View
                style={[
                  styles.monthFillOut,
                  { width: `${Math.round((item.expense / max) * 100)}%` },
                ]}
              />
            </View>
          </View>
        </View>
      ))}
      <View style={styles.legendRow}>
        <Text style={[styles.legend, { color: colors.success }]}>Entradas</Text>
        <Text style={[styles.legend, { color: "#D97706" }]}>Saidas</Text>
      </View>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    statusBlock: { gap: 6 },
    statusRow: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
    statusLabel: { fontSize: 13, color: colors.text, fontWeight: "600" },
    statusValue: { fontSize: 13, color: colors.muted, fontWeight: "700" },
    track: {
      height: 8,
      borderRadius: 999,
      backgroundColor: colors.surface2,
      overflow: "hidden",
    },
    fill: { height: "100%", borderRadius: 999 },
    metric: {
      flex: 1,
      minWidth: "45%",
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.card,
      padding: 12,
      gap: 4,
    },
    metricLabel: { fontSize: 12, color: colors.muted, fontWeight: "700" },
    metricValue: { fontSize: 20, fontWeight: "800" },
    columnWrap: { gap: 8 },
    columnRow: { flexDirection: "row", alignItems: "flex-end", gap: 8, minHeight: 160 },
    columnItem: { flex: 1, alignItems: "center", gap: 4 },
    columnValue: { fontSize: 11, color: colors.muted, fontWeight: "700" },
    columnBar: { width: "70%", borderRadius: 6, minHeight: 8 },
    columnLabel: { fontSize: 10, color: colors.muted, textAlign: "center" },
    monthWrap: { gap: 10 },
    monthRow: { gap: 4 },
    monthLabel: { fontSize: 12, fontWeight: "700", color: colors.text },
    monthBars: { gap: 4 },
    monthBarBlock: {
      height: 8,
      borderRadius: 999,
      backgroundColor: colors.surface2,
      overflow: "hidden",
    },
    monthFillIn: { height: "100%", backgroundColor: "#059669" },
    monthFillOut: { height: "100%", backgroundColor: "#D97706" },
    legendRow: { flexDirection: "row", gap: 12, marginTop: 4 },
    legend: { fontSize: 11, fontWeight: "700" },
  });
}
