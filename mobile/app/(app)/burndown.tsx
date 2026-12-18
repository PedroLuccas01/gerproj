import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../src/auth/AuthContext";
import { useAppData } from "../../src/hooks/useAppData";
import { t } from "../../src/i18n";
import { addDaysIso, diffDays, eachDay, formatBr, todayIso } from "../../src/lib/dates";
import type { Task } from "../../src/types";
import type { ThemeColors } from "../../src/theme";
import { useTheme } from "../../src/theme/ThemeContext";

function buildBurndown(start: string, end: string, tasks: Task[]) {
  if (!tasks.length) return { total: 0, points: [] as { day: string; remaining: number; ideal: number }[] };

  const total = tasks.length;
  const span = Math.max(1, diffDays(start, end));
  const today = todayIso();
  const plotEnd = today < end ? today : end;

  let days = eachDay(start, plotEnd);
  if (days.length < 2) {
    days = start < end ? [start, end] : [start, addDaysIso(start, 1)];
  }

  // sample to keep mobile chart readable
  const step = Math.max(1, Math.ceil(days.length / 12));
  const sampled = days.filter((_, index) => index % step === 0 || index === days.length - 1);

  const points = sampled.map((day) => {
    const dayIndex = Math.max(0, diffDays(start, day));
    const remaining = tasks.filter((task) => {
      if (!task.completed) return true;
      if (!task.completedAt) return false;
      return task.completedAt > day;
    }).length;
    const ideal = Math.max(0, total * (1 - dayIndex / span));
    return { day, remaining, ideal };
  });
  return { total, points };
}

export default function BurndownScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const { state, loading, error, reload } = useAppData(Boolean(user?.isManagement));
  const projects = state?.projects ?? [];
  const [projectId, setProjectId] = useState("");
  const [assigneeId, setAssigneeId] = useState("all");

  const selectedId =
    projectId||projects.find((project) => project.status === "em_andamento")?.id||projects[0]?.id||"";

  const project = projects.find((item) => item.id === selectedId) ?? null;
  const tasks = useMemo(
    () => (state?.tasks ?? []).filter((task) => task.projectId === selectedId),
    [state?.tasks, selectedId],
  );

  const people = useMemo(
    () =>
      [...(state?.collaborators ?? [])]
        .filter((person) => person.active !== false)
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [state?.collaborators],
  );

  const filteredTasks = useMemo(() => {
    if (assigneeId === "all") return tasks;
    if (assigneeId === "none") return tasks.filter((task) => task.assigneeIds.length === 0);
    return tasks.filter((task) => task.assigneeIds.includes(assigneeId));
  }, [tasks, assigneeId]);

  const chart = useMemo(
    () => (project ? buildBurndown(project.startDate, project.endDate, tasks) : null),
    [project, tasks],
  );

  const done = filteredTasks.filter((task) => task.completed||task.progress >= 100).length;
  const remaining = filteredTasks.length - done;
  const maxY = Math.max(1, chart?.total ?? 1);

  if (!user?.isManagement) {
    return (
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <View style={styles.content}>
          <Text style={styles.title}>Burndown</Text>
          <Text style={styles.subtitle}>{t.acessoGestao}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} />}
      >
        <Text style={styles.title}>Burndown</Text>

        <Text style={styles.label}>Projeto</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {projects.map((item) => {
            const active = item.id === selectedId;
            return (
              <Pressable
                key={item.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setProjectId(item.id)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
                  {item.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={styles.label}>Responsavel</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {[
            { id: "all", label: "Todos" },
            { id: "none", label: "Sem responsavel" },
            ...people.map((person) => ({ id: person.id, label: person.name })),
          ].map((item) => {
            const active = item.id === assigneeId;
            return (
              <Pressable
                key={item.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setAssigneeId(item.id)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading && !state ? <ActivityIndicator color={colors.navy} /> : null}

        {!project ? (
          <Text style={styles.empty}>Cadastre um projeto para ver o burndown.</Text>
        ) : (
          <>
            <View style={styles.statsRow}>
              <View style={styles.stat}>
                <Text style={styles.statLabel}>Tarefas</Text>
                <Text style={styles.statValue}>{filteredTasks.length}</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statLabel}>Concluidas</Text>
                <Text style={styles.statValue}>{done}</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statLabel}>Restantes</Text>
                <Text style={styles.statValue}>{remaining}</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statLabel}>Conclusao</Text>
                <Text style={styles.statValue}>
                  {filteredTasks.length ? `${Math.round((done / filteredTasks.length) * 100)}%` : "0%"}
                </Text>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Ideal vs restante</Text>
              <Text style={styles.meta}>
                {formatBr(project.startDate)} a {formatBr(project.endDate)}
              </Text>
              {chart && chart.points.length ? (
                <View style={styles.chartRow}>
                  {chart.points.map((point) => {
                    const idealH = Math.max(4, Math.round((point.ideal / maxY) * 110));
                    const remainH = Math.max(4, Math.round((point.remaining / maxY) * 110));
                    return (
                      <View key={point.day} style={styles.chartCol}>
                        <View style={styles.bars}>
                          <View style={[styles.idealBar, { height: idealH }]} />
                          <View style={[styles.remainBar, { height: remainH }]} />
                        </View>
                        <Text style={styles.chartLabel}>{formatBr(point.day).slice(0, 5)}</Text>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <Text style={styles.empty}>Inclua tarefas no cronograma para gerar o grafico.</Text>
              )}
              <View style={styles.legend}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendSwatch, { backgroundColor: "#94A3B8" }]} />
                  <Text style={styles.meta}>Ideal</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendSwatch, { backgroundColor: colors.navy }]} />
                  <Text style={styles.meta}>Restante</Text>
                </View>
              </View>
            </View>

            {filteredTasks.slice(0, 40).map((task) => (
              <View key={task.id} style={styles.taskCard}>
                <Text style={styles.taskName}>{task.name}</Text>
                <Text style={styles.meta}>
                  {task.progress}% | {formatBr(task.startDate)} a {formatBr(task.endDate)}
                </Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.page },
  content: { padding: 16, paddingBottom: 40, gap: 10 },
  title: { fontSize: 24, fontWeight: "700", color: colors.navy },
  subtitle: { fontSize: 14, color: colors.muted },
  label: { fontSize: 13, fontWeight: "700", color: colors.text, marginTop: 4 },
  chips: { gap: 8, paddingVertical: 2 },
  chip: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.card,
    maxWidth: 220,
  },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontSize: 12, fontWeight: "700", color: colors.text },
  chipTextActive: { color: colors.white },
  statsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: {
    width: "47%",
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 12,
  },
  statLabel: { fontSize: 11, color: colors.muted, fontWeight: "700" },
  statValue: { marginTop: 4, fontSize: 22, fontWeight: "800", color: colors.navy },
  card: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 14,
    gap: 8,
  },
  cardTitle: { fontSize: 15, fontWeight: "700", color: colors.navy },
  meta: { fontSize: 12, color: colors.muted },
  chartRow: { flexDirection: "row", alignItems: "flex-end", gap: 6, minHeight: 140 },
  chartCol: { flex: 1, alignItems: "center", gap: 4 },
  bars: { flexDirection: "row", alignItems: "flex-end", gap: 2, height: 110 },
  idealBar: { width: 6, borderRadius: 4, backgroundColor: "#94A3B8" },
  remainBar: { width: 6, borderRadius: 4, backgroundColor: colors.navy },
  chartLabel: { fontSize: 9, color: colors.muted },
  legend: { flexDirection: "row", gap: 14 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendSwatch: { width: 12, height: 4, borderRadius: 2 },
  taskCard: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 12,
    gap: 2,
  },
  taskName: { fontSize: 14, fontWeight: "700", color: colors.text },
  error: { color: colors.danger, fontSize: 13 },
  empty: { color: colors.muted, fontSize: 14 },
});
}
