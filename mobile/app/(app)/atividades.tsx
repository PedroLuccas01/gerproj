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
import { apiRequest } from "../../src/api/client";
import { useAuth } from "../../src/auth/AuthContext";
import { useAppData } from "../../src/hooks/useAppData";
import { t } from "../../src/i18n";
import {
  buildMyActivities,
  SITUATION_LABEL,
  type MyActivityItem,
} from "../../src/lib/activities";
import {
  overlapsPeriod,
  periodOptions,
  type ActivityPeriodFilter,
} from "../../src/lib/activity-period";
import { formatBr, todayIso } from "../../src/lib/dates";
import type { ThemeColors } from "../../src/theme";
import { useTheme } from "../../src/theme/ThemeContext";
import { ColumnChart, MetricCard, StatusBarRow } from "../../src/ui/charts";

const SITUATION_COLOR: Record<string, string> = {
  concluida: "#059669",
  atrasada: "#DC2626",
  programada: "#D97706",
  adiantada: "#0284C7",
};

type SituationFilter = "all" | "concluida" | "atrasada" | "programada" | "adiantada";

export default function AtividadesScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const { state, loading, error, reload } = useAppData(Boolean(user));
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [situation, setSituation] = useState<SituationFilter>("all");
  const [projectId, setProjectId] = useState("");
  const [period, setPeriod] = useState<ActivityPeriodFilter>("current");
  const today = todayIso();
  const periods = useMemo(() => periodOptions(today), [today]);

  const allMine = useMemo(
    () => buildMyActivities(state?.tasks ?? [], state?.projects ?? [], user?.collaboratorId ?? null, today),
    [state?.tasks, state?.projects, user?.collaboratorId, today],
  );

  const projects = useMemo(() => {
    const map = new Map(allMine.map((item) => [item.project.id, item.project.name]));
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [allMine]);

  const filtered = useMemo(
    () =>
      allMine.filter((item) => {
        if (projectId && item.project.id !== projectId) return false;
        if (situation !== "all" && item.situation !== situation) return false;
        return overlapsPeriod(item, period, today);
      }),
    [allMine, projectId, situation, period, today],
  );

  const summary = useMemo(() => {
    const total = filtered.length;
    const concluida = filtered.filter((item) => item.situation === "concluida").length;
    const programada = filtered.filter((item) => item.situation === "programada").length;
    const atrasada = filtered.filter((item) => item.situation === "atrasada").length;
    const adiantada = filtered.filter((item) => item.situation === "adiantada").length;
    const completion = total ? Math.round((concluida / total) * 100) : 0;
    return { total, concluida, programada, atrasada, adiantada, completion };
  }, [filtered]);

  const byProject = useMemo(() => {
    const map = new Map<string, { id: string; label: string; value: number; tone: "good" | "bad"; late: number; done: number }>();
    for (const item of filtered) {
      const current = map.get(item.project.id) ?? {
        id: item.project.id,
        label: item.project.name,
        value: 0,
        tone: "good" as const,
        late: 0,
        done: 0,
      };
      current.value += 1;
      if (item.situation === "atrasada") current.late += 1;
      if (item.situation === "concluida") current.done += 1;
      current.tone = current.late > current.done ? "bad" : "good";
      map.set(item.project.id, current);
    }
    return [...map.values()].sort((a, b) => b.value - a.value).slice(0, 6);
  }, [filtered]);

  async function finalize(item: MyActivityItem) {
    if (item.hasChildren || item.situation === "concluida") return;
    setBusyId(item.task.id);
    setMessage(null);
    try {
      await apiRequest(`/api/tasks/${item.task.id}/toggle`, {
        method: "POST",
        body: { progress: 100 },
      });
      setMessage("Atividade finalizada");
      await reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : t.erroCarregar);
    } finally {
      setBusyId(null);
    }
  }

  if (!user?.collaboratorId) {
    return (
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <View style={styles.content}>
          <Text style={styles.title}>{t.minhasAtividades}</Text>
          <Text style={styles.subtitle}>{t.semColaborador}</Text>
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
        <Text style={styles.title}>{t.minhasAtividades}</Text>

        <View style={styles.metrics}>
          <MetricCard label="Total" value={String(summary.total)} />
          <MetricCard label="Conclusao" value={`${summary.completion}%`} />
          <MetricCard label="Atrasadas" value={String(summary.atrasada)} tone="danger" />
          <MetricCard label="Adiantadas" value={String(summary.adiantada)} tone="info" />
        </View>

        <View style={styles.panel}>
          <Text style={styles.panelTitle}>Status das atividades</Text>
          <StatusBarRow label={t.concluida} value={summary.concluida} total={summary.total} color={colors.success} />
          <StatusBarRow label={t.programada} value={summary.programada} total={summary.total} color="#D97706" />
          <StatusBarRow label={t.atrasada} value={summary.atrasada} total={summary.total} color={colors.danger} />
          <StatusBarRow label={t.adiantada} value={summary.adiantada} total={summary.total} color="#0284C7" />
        </View>

        <View style={styles.panel}>
          <Text style={styles.panelTitle}>Distribuicao por projeto</Text>
          {byProject.length ? (
            <ColumnChart items={byProject} />
          ) : (
            <Text style={styles.empty}>Nenhuma atividade para exibir.</Text>
          )}
        </View>

        <Text style={styles.label}>Periodo</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {periods.map((option) => {
            const active = period === option.value;
            return (
              <Pressable
                key={String(option.value)}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setPeriod(option.value)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={styles.label}>Situacao</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {(
            [
              ["all", "Todas"],
              ["programada", t.programada],
              ["atrasada", t.atrasada],
              ["adiantada", t.adiantada],
              ["concluida", t.concluida],
            ] as const
          ).map(([value, label]) => {
            const active = situation === value;
            return (
              <Pressable
                key={value}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setSituation(value)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={styles.label}>Projeto</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Pressable
            style={[styles.chip, !projectId && styles.chipActive]}
            onPress={() => setProjectId("")}
          >
            <Text style={[styles.chipText, !projectId && styles.chipTextActive]}>Todos</Text>
          </Pressable>
          {projects.map((project) => {
            const active = projectId === project.id;
            return (
              <Pressable
                key={project.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setProjectId(project.id)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
                  {project.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {message ? <Text style={styles.message}>{message}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading && !state ? <ActivityIndicator color={colors.navy} /> : null}
        {!loading && filtered.length === 0 ? <Text style={styles.empty}>{t.semAtividades}</Text> : null}

        {filtered.map((item) => {
          const color = SITUATION_COLOR[item.situation] ?? colors.muted;
          return (
            <View key={item.task.id} style={styles.card}>
              <View style={styles.row}>
                <Text style={[styles.badge, { color, borderColor: color }]}>
                  {SITUATION_LABEL[item.situation]}
                </Text>
                <Text style={styles.progress}>
                  {t.progresso}: {item.progress}%
                </Text>
              </View>
              <Text style={styles.cardTitle}>{item.task.name}</Text>
              <Text style={styles.cardMeta}>
                {t.projeto}: {item.project.name}
              </Text>
              <Text style={styles.cardMeta}>
                {formatBr(item.task.startDate)} a {formatBr(item.task.endDate)}
              </Text>
              {!item.hasChildren && item.situation !== "concluida" ? (
                <Pressable
                  style={[styles.button, busyId === item.task.id && styles.disabled]}
                  disabled={busyId === item.task.id}
                  onPress={() => void finalize(item)}
                >
                  {busyId === item.task.id ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <Text style={styles.buttonText}>{t.finalizar}</Text>
                  )}
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.page },
  content: { padding: 16, paddingBottom: 40, gap: 10 },
  title: { fontSize: 24, fontWeight: "700", color: colors.navy },
  subtitle: { fontSize: 14, color: colors.muted, marginBottom: 4 },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  panel: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 14,
    gap: 10,
  },
  panelTitle: { fontSize: 14, fontWeight: "700", color: colors.navy },
  label: { fontSize: 13, fontWeight: "700", color: colors.text, marginTop: 4 },
  chips: { gap: 8, paddingVertical: 2 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: 200,
  },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { color: colors.text, fontWeight: "600", fontSize: 12 },
  chipTextActive: { color: colors.white },
  card: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 14,
    gap: 6,
  },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  badge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 11,
    fontWeight: "700",
    overflow: "hidden",
  },
  progress: { fontSize: 12, color: colors.muted, fontWeight: "600" },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  cardMeta: { fontSize: 12, color: colors.muted },
  button: {
    marginTop: 8,
    backgroundColor: colors.brand,
    borderRadius: 10,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: colors.white, fontWeight: "700" },
  disabled: { opacity: 0.7 },
  message: { color: colors.success, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
  empty: { color: colors.muted, fontSize: 14, marginTop: 8 },
});
}
