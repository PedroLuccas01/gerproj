import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { apiRequest } from "../../src/api/client";
import { useAuth } from "../../src/auth/AuthContext";
import { STATUS_COLOR, STATUS_OPTIONS } from "../../src/constants";
import { useAppData } from "../../src/hooks/useAppData";
import { t } from "../../src/i18n";
import { isAllocatedToProject, STATUS_LABEL } from "../../src/lib/activities";
import { addDaysIso, diffDays, formatBr, formatDateTimeBr, todayIso } from "../../src/lib/dates";
import { scheduleProgress } from "../../src/lib/schedule-progress";
import { startShiftWithLocation } from "../../src/lib/shift-start";
import type { ThemeColors } from "../../src/theme";
import { useTheme } from "../../src/theme/ThemeContext";
import type { Project, ProjectStatus, Task } from "../../src/types";
import { useNotificationsContext } from "../../src/notifications/NotificationsContext";
import { LateBadge, LateCard, LateMetricShell } from "../../src/ui/LateAlert";
import { IconAction } from "../../src/ui/IconAction";

type MetricIcon = keyof typeof Ionicons.glyphMap;

const HIDDEN_KEY = "pdef-hidden-projects";

function hiddenStorageKey(userId: string) {
  return `${HIDDEN_KEY}:${userId}`;
}

function expectedProgress(project: Project, today: string) {
  if (!project.startDate || !project.endDate) return 0;
  if (today <= project.startDate) return 0;
  if (today >= project.endDate) return 100;
  const total = Math.max(1, diffDays(project.startDate, project.endDate));
  const elapsed = diffDays(project.startDate, today);
  return Math.max(0, Math.min(100, Math.round((elapsed / total) * 100)));
}

function overdueActivities(tasks: Task[], today: string) {
  return tasks.filter((task) => {
    if (task.completed) return false;
    const end =
      task.endDate ??
      (task.startDate ? addDaysIso(task.startDate, Math.max(1, task.durationDays)) : null);
    return Boolean(end && end < today);
  });
}

function inWindow(project: Project, days: number, today: string) {
  if (!project.endDate || project.status === "cancelado") return false;
  const limit = addDaysIso(today, days);
  return project.endDate >= today && project.endDate <= limit;
}

export default function EntregasScreen() {
  const { user } = useAuth();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => makeStyles(colors, theme), [colors, theme]);
  const router = useRouter();
  const { state, loading, error, reload } = useAppData(Boolean(user));
  const { openShift, setOpenShift } = useNotificationsContext();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<ProjectStatus | "all">("all");
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [showHidden, setShowHidden] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const today = todayIso();

  useEffect(() => {
    if (!user?.id) return;
    void AsyncStorage.getItem(hiddenStorageKey(user.id)).then((raw) => {
      try {
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];
        setHiddenIds(
          new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : []),
        );
      } catch {
        setHiddenIds(new Set());
      }
    });
  }, [user?.id]);

  async function persistHidden(next: Set<string>) {
    setHiddenIds(next);
    if (!user?.id) return;
    await AsyncStorage.setItem(hiddenStorageKey(user.id), JSON.stringify([...next]));
  }

  const visibleProjects = useMemo(() => {
    return (state?.projects ?? []).filter((project) => {
      if (user?.isManagement) return true;
      return isAllocatedToProject(project, user?.collaboratorId ?? null);
    });
  }, [state?.projects, user?.collaboratorId, user?.isManagement]);

  const overdueByProject = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const project of visibleProjects) {
      if (project.status === "cancelado") continue;
      const late = overdueActivities(
        (state?.tasks ?? []).filter((task) => task.projectId === project.id),
        today,
      );
      if (late.length) map.set(project.id, late);
    }
    return map;
  }, [visibleProjects, state?.tasks, today]);

  const cards = useMemo(() => {
    const withDeadline = visibleProjects.filter((p) => p.endDate && p.status !== "cancelado");
    const overdue = visibleProjects.filter(
      (p) => p.status !== "cancelado" && overdueByProject.has(p.id),
    );
    const iconBg = (light: string, dark: string) => (theme === "dark" ? dark : light);
    const iconFg = (light: string, dark: string) => (theme === "dark" ? dark : light);
    return [
      {
        label: "Projetos com prazo",
        value: withDeadline.length,
        icon: "calendar-outline" as MetricIcon,
        iconBg: iconBg("#DBEAFE", "rgba(37,99,235,0.25)"),
        iconFg: iconFg("#2563EB", "#93C5FD"),
      },
      {
        label: "Proximos 30 dias",
        value: withDeadline.filter((p) => inWindow(p, 30, today)).length,
        icon: "time-outline" as MetricIcon,
        iconBg: iconBg("#FEF3C7", "rgba(217,119,6,0.25)"),
        iconFg: iconFg("#D97706", "#FBBF24"),
      },
      {
        label: "Proximos 60 dias",
        value: withDeadline.filter((p) => inWindow(p, 60, today)).length,
        icon: "time-outline" as MetricIcon,
        iconBg: iconBg("#FFEDD5", "rgba(234,88,12,0.25)"),
        iconFg: iconFg("#EA580C", "#FB923C"),
      },
      {
        label: "Proximos 90 dias",
        value: withDeadline.filter((p) => inWindow(p, 90, today)).length,
        icon: "time-outline" as MetricIcon,
        iconBg: iconBg("#EDE9FE", "rgba(124,58,237,0.25)"),
        iconFg: iconFg("#7C3AED", "#C4B5FD"),
      },
      {
        label: "Em atraso",
        value: overdue.length,
        icon: "alert-circle-outline" as MetricIcon,
        iconBg: iconBg("#FEE2E2", "rgba(220,38,38,0.25)"),
        iconFg: iconFg("#DC2626", "#FCA5A5"),
        alert: overdue.length > 0,
      },
      {
        label: "Concluido",
        value: visibleProjects.filter((p) => p.status === "concluido").length,
        icon: "checkmark-circle-outline" as MetricIcon,
        iconBg: iconBg("#D1FAE5", "rgba(5,150,105,0.25)"),
        iconFg: iconFg("#059669", "#6EE7B7"),
      },
    ];
  }, [visibleProjects, overdueByProject, today, theme]);

  const filtered = useMemo(() => {
    return visibleProjects
      .filter((project) => {
        if (!showHidden && hiddenIds.has(project.id)) return false;
        const q = query.trim().toLowerCase();
        const matchesQuery = !q || project.name.toLowerCase().includes(q);
        const matchesStatus = status === "all" || project.status === status;
        return matchesQuery && matchesStatus;
      })
      .sort((a, b) => {
        const aLate = overdueByProject.has(a.id);
        const bLate = overdueByProject.has(b.id);
        if (aLate !== bLate) return aLate ? -1 : 1;
        return a.startDate.localeCompare(b.startDate);
      });
  }, [visibleProjects, query, status, overdueByProject, hiddenIds, showHidden]);

  async function startShift(project: Project) {
    setMessage(null);
    setBusyId(project.id);
    try {
      const data = await startShiftWithLocation(project, state?.clients ?? []);
      if (!data) return;
      setOpenShift(data);
      setMessage(t.jornadaIniciada);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : t.erroCarregar);
    } finally {
      setBusyId(null);
    }
  }

  async function endShift() {
    if (!openShift) return;
    setMessage(null);
    setBusyId(openShift.id);
    try {
      await apiRequest(`/api/work-shifts/${openShift.id}`, { method: "PATCH" });
      setOpenShift(null);
      setMessage(t.jornadaFinalizada);
    } catch (err) {
      const text = err instanceof Error ? err.message : t.erroCarregar;
      if (text.includes("já foi finalizada")) setOpenShift(null);
      setMessage(text);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} />}
      >
        <Text style={styles.title}>Linha do tempo de entregas</Text>

        <View style={styles.cardsGrid}>
          {cards.map((card) => (
            <LateMetricShell
              key={card.label}
              active={Boolean(card.alert)}
              style={styles.metricCard}
            >
              <View style={styles.metricTop}>
                <Text style={styles.metricLabel} numberOfLines={2}>
                  {card.label}
                </Text>
                <View style={[styles.metricIcon, { backgroundColor: card.iconBg }]}>
                  <Ionicons name={card.icon} size={14} color={card.iconFg} />
                </View>
              </View>
              <Text style={styles.metricValue}>{card.value}</Text>
            </LateMetricShell>
          ))}
        </View>

        {openShift ? (
          <View style={styles.shiftCard}>
            <Text style={styles.shiftLabel}>{t.jornadaAberta}</Text>
            <Text style={styles.shiftName}>{openShift.projectName}</Text>
            <Text style={styles.shiftMeta}>Desde {formatDateTimeBr(openShift.startedAt)}</Text>
            {openShift.exitedAt ? (
              <Text style={styles.shiftMeta}>
                Saiu do raio da empresa às {formatDateTimeBr(openShift.exitedAt)}
                {openShift.autoEndAt ? `. Encerra sozinha às ${formatDateTimeBr(openShift.autoEndAt)}` : ""}
              </Text>
            ) : null}
            <View style={styles.iconActions}>
              <IconAction
                name="stop"
                label={t.finalizarJornada}
                variant="danger"
                disabled={busyId === openShift.id}
                onPress={() => void endShift()}
              />
            </View>
          </View>
        ) : null}

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar projeto por nome..."
          placeholderTextColor={colors.muted}
          style={styles.search}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Pressable
            style={[styles.chip, status === "all" && styles.chipActive]}
            onPress={() => setStatus("all")}
          >
            <Text style={[styles.chipText, status === "all" && styles.chipTextActive]}>Todos</Text>
          </Pressable>
          {STATUS_OPTIONS.map((option) => {
            const active = status === option.value;
            return (
              <Pressable
                key={option.value}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setStatus(option.value)}
              >
                <View
                  style={[styles.dot, { backgroundColor: STATUS_COLOR[option.value] ?? colors.muted }]}
                />
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {hiddenIds.size > 0 ? (
          <Pressable style={styles.ghostBtn} onPress={() => setShowHidden((prev) => !prev)}>
            <Text style={styles.ghostText}>
              {showHidden ? "Ocultos visiveis" : `Mostrar ocultos (${hiddenIds.size})`}
            </Text>
          </Pressable>
        ) : null}

        {message ? <Text style={styles.message}>{message}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading && !state ? <ActivityIndicator color={colors.navy} /> : null}
        {!loading && filtered.length === 0 ? <Text style={styles.empty}>{t.semProjetos}</Text> : null}

        {filtered.map((project) => {
          const tasks = (state?.tasks ?? []).filter((task) => task.projectId === project.id);
          const progress = scheduleProgress(tasks);
          const expected = expectedProgress(project, today);
          const overdue = overdueByProject.get(project.id) ?? [];
          const isLate = overdue.length > 0;
          const activeHere = openShift?.projectId === project.id;
          const canStart = Boolean(user?.collaboratorId) && !openShift;
          const color = STATUS_COLOR[project.status] ?? colors.brand;
          const hidden = hiddenIds.has(project.id);

          return (
            <LateCard key={project.id} active={isLate} style={hidden ? styles.cardHidden : undefined}>
              <Pressable onPress={() => router.push(`/projetos/${project.id}` as never)}>
                <View style={styles.cardTop}>
                  <Text style={styles.cardTitle} numberOfLines={2}>
                    {project.name}
                  </Text>
                  <View style={[styles.statusPill, { backgroundColor: `${color}22` }]}>
                    <Text style={[styles.statusText, { color }]}>
                      {STATUS_LABEL[project.status] ?? project.status}
                    </Text>
                  </View>
                </View>
                <Text style={styles.cardMeta}>
                  {formatBr(project.startDate)}
                  {" a "}
                  {formatBr(project.endDate)}
                </Text>
                <LateBadge
                  active={isLate}
                  label={`${overdue.length} atrasada${overdue.length === 1 ? "" : "s"}`}
                />

                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${progress}%`, backgroundColor: color }]} />
                  <View style={[styles.expectedMark, { left: `${Math.min(100, Math.max(0, expected))}%` }]} />
                </View>
                <View style={styles.progressMeta}>
                  <Text style={styles.progressLabel}>Real {progress}%</Text>
                  <Text style={styles.progressLabel}>Esperado {expected}%</Text>
                </View>
              </Pressable>

              <View style={styles.iconActions}>
                {canStart ? (
                  busyId === project.id ? (
                    <ActivityIndicator color={colors.brand} />
                  ) : (
                    <IconAction
                      name="play"
                      label="Iniciar"
                      variant="primary"
                      onPress={() => void startShift(project)}
                    />
                  )
                ) : null}
                {activeHere ? (
                  <IconAction
                    name="stop"
                    label="Finalizar"
                    variant="danger"
                    disabled={busyId === openShift?.id}
                    onPress={() => void endShift()}
                  />
                ) : null}
                <IconAction
                  name={hidden ? "show" : "hide"}
                  label={hidden ? "Mostrar" : "Ocultar"}
                  onPress={() => {
                    if (hidden) {
                      const next = new Set(hiddenIds);
                      next.delete(project.id);
                      void persistHidden(next);
                    } else {
                      void persistHidden(new Set([...hiddenIds, project.id]));
                    }
                  }}
                />
              </View>
            </LateCard>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(colors: ThemeColors, theme: "light" | "dark") {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.page },
    content: { padding: 16, paddingBottom: 40, gap: 10 },
    title: { fontSize: 22, fontWeight: "700", color: colors.navy },
    subtitle: { fontSize: 13, color: colors.muted, marginBottom: 2, lineHeight: 18 },
    cardsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    metricCard: {
      width: "31.5%",
      minWidth: 100,
      flexGrow: 1,
      borderRadius: 6,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.card,
      overflow: "hidden",
    },
    metricTop: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 6,
    },
    metricLabel: {
      flex: 1,
      fontSize: 11,
      fontWeight: "600",
      color: colors.muted,
      lineHeight: 14,
    },
    metricIcon: {
      width: 28,
      height: 28,
      borderRadius: 6,
      alignItems: "center",
      justifyContent: "center",
    },
    metricValue: { marginTop: 10, fontSize: 26, fontWeight: "700", color: colors.navy },
    search: {
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: 6,
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: colors.control,
      color: colors.text,
    },
    chips: { gap: 8, paddingVertical: 2 },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 8,
      backgroundColor: colors.card,
    },
    chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
    chipText: { fontSize: 12, fontWeight: "700", color: colors.text },
    chipTextActive: { color: colors.white },
    dot: { width: 8, height: 8, borderRadius: 999 },
    ghostBtn: {
      alignSelf: "flex-start",
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.chipBg,
    },
    ghostText: { color: colors.navy, fontWeight: "700", fontSize: 12 },
    shiftCard: {
      borderRadius: 8,
      backgroundColor: theme === "dark" ? "#0F2A1F" : "#ECFDF5",
      borderWidth: 1,
      borderColor: theme === "dark" ? "#14532D" : "#A7F3D0",
      padding: 14,
      gap: 4,
    },
    shiftLabel: { fontSize: 12, fontWeight: "700", color: colors.success },
    shiftName: { fontSize: 16, fontWeight: "700", color: colors.text },
    shiftMeta: { fontSize: 12, color: colors.muted, marginBottom: 8 },
    cardHidden: { opacity: 0.65 },
    cardTop: { flexDirection: "row", justifyContent: "space-between", gap: 8, alignItems: "flex-start" },
    cardTitle: { flex: 1, fontSize: 15, fontWeight: "700", color: colors.text },
    statusPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
    statusText: { fontSize: 11, fontWeight: "700" },
    cardMeta: { fontSize: 12, color: colors.muted },
    progressTrack: {
      marginTop: 8,
      height: 12,
      borderRadius: 999,
      backgroundColor: colors.surface2,
      overflow: "hidden",
      position: "relative",
    },
    progressFill: { height: "100%", borderRadius: 999 },
    expectedMark: {
      position: "absolute",
      top: -2,
      width: 2,
      height: 16,
      backgroundColor: "#F97316",
      marginLeft: -1,
    },
    progressMeta: { flexDirection: "row", justifyContent: "space-between" },
    progressLabel: { fontSize: 11, color: colors.muted, fontWeight: "600" },
    iconActions: { flexDirection: "row", gap: 6, marginTop: 6, justifyContent: "flex-end" },
    message: { color: colors.success, fontSize: 13 },
    error: { color: colors.danger, fontSize: 13 },
    empty: { color: colors.muted, fontSize: 14, marginTop: 8 },
  });
}
