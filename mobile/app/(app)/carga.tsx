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
import { AREA_LABEL, AREA_OPTIONS } from "../../src/constants";
import { useAppData } from "../../src/hooks/useAppData";
import { t } from "../../src/i18n";
import { formatBr, startOfWeek, todayIso, weekEnd } from "../../src/lib/dates";
import { buildWorkload, CONFLICT_FRENTES } from "../../src/lib/workload";
import type { ThemeColors } from "../../src/theme";
import { useTheme } from "../../src/theme/ThemeContext";

export default function CargaScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const { state, loading, error, reload } = useAppData(Boolean(user?.isManagement));
  const [area, setArea] = useState("all");
  const today = todayIso();
  const thisWeek = startOfWeek(today);

  const people = useMemo(
    () =>
      buildWorkload({
        collaborators: state?.collaborators ?? [],
        projects: state?.projects ?? [],
        tasks: state?.tasks ?? [],
        today,
      }),
    [state?.collaborators, state?.projects, state?.tasks, today],
  );

  const projectName = useMemo(
    () => new Map((state?.projects ?? []).map((project) => [project.id, project.name])),
    [state?.projects],
  );

  const visible = useMemo(
    () =>
      people.filter((person) => {
        if (area !== "all" && (person.collaborator.area ?? "") !== area) return false;
        return true;
      }),
    [people, area],
  );

  const conflictNow = people.filter((person) => person.thisWeekFrentes >= CONFLICT_FRENTES);
  const watchNow = people.filter((person) => person.thisWeekFrentes === 2);

  if (!user?.isManagement) {
    return (
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <View style={styles.content}>
          <Text style={styles.title}>Carga da equipe</Text>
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
        <Text style={styles.title}>Carga da equipe</Text>
        <Text style={styles.meta}>
          {formatBr(thisWeek)} a {formatBr(weekEnd(thisWeek))}
        </Text>

        <View style={styles.statsRow}>
          <View style={[styles.stat, conflictNow.length ? styles.statDanger : null]}>
            <Text style={styles.statLabel}>3+ frentes</Text>
            <Text style={styles.statValue}>{conflictNow.length}</Text>
          </View>
          <View style={[styles.stat, watchNow.length ? styles.statWatch : null]}>
            <Text style={styles.statLabel}>2 frentes</Text>
            <Text style={styles.statValue}>{watchNow.length}</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>Com carga</Text>
            <Text style={styles.statValue}>{people.length}</Text>
          </View>
        </View>

        {conflictNow.length ? (
          <View style={styles.alert}>
            <Text style={styles.alertText}>
              {conflictNow.map((person) => person.collaborator.name).join(", ")} em 3+ projetos nesta
              semana.
            </Text>
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Pressable
            style={[styles.chip, area === "all" && styles.chipActive]}
            onPress={() => setArea("all")}
          >
            <Text style={[styles.chipText, area === "all" && styles.chipTextActive]}>Todas</Text>
          </Pressable>
          {AREA_OPTIONS.map((item) => {
            const active = area === item;
            return (
              <Pressable
                key={item}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setArea(item)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {AREA_LABEL[item] ?? item}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading && !state ? <ActivityIndicator color={colors.navy} /> : null}
        {!loading && visible.length === 0 ? (
          <Text style={styles.empty}>Nenhuma carga no periodo.</Text>
        ) : null}

        {visible.map((person) => {
          const tone =
            person.thisWeekFrentes >= CONFLICT_FRENTES
              ? colors.danger
              : person.thisWeekFrentes === 2
                ? "#D97706"
                : colors.success;
          return (
            <View key={person.collaborator.id} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{person.collaborator.name}</Text>
                  <Text style={styles.meta}>
                    {AREA_LABEL[person.collaborator.area ?? ""] ?? person.collaborator.area ?? "-"}
                    {person.collaborator.role ? `  |  ${person.collaborator.role}` : ""}
                  </Text>
                </View>
                <Text style={[styles.frentes, { color: tone }]}>{person.thisWeekFrentes}</Text>
              </View>
              {person.thisWeekProjects.length ? (
                person.thisWeekProjects.map((item) => (
                  <Text key={item.projectId} style={styles.projectLine}>
                    {projectName.get(item.projectId) ?? item.projectId}  |  {item.taskCount} tarefa(s)
                  </Text>
                ))
              ) : (
                <Text style={styles.meta}>Sem frentes nesta semana.</Text>
              )}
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
  subtitle: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  statsRow: { flexDirection: "row", gap: 8 },
  stat: {
    flex: 1,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 10,
  },
  statDanger: { backgroundColor: "#FEF2F2", borderColor: "#FCA5A5" },
  statWatch: { backgroundColor: "#FFFBEB", borderColor: "#FCD34D" },
  statLabel: { fontSize: 11, color: colors.muted, fontWeight: "700" },
  statValue: { marginTop: 4, fontSize: 22, fontWeight: "800", color: colors.navy },
  alert: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#FCA5A5",
    backgroundColor: "#FEF2F2",
    padding: 12,
  },
  alertText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
  chips: { gap: 8, paddingVertical: 2 },
  chip: {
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
  card: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 14,
    gap: 4,
  },
  cardTop: { flexDirection: "row", gap: 8, alignItems: "center" },
  cardTitle: { fontSize: 15, fontWeight: "700", color: colors.text },
  meta: { fontSize: 12, color: colors.muted },
  frentes: { fontSize: 28, fontWeight: "800" },
  projectLine: { fontSize: 13, color: colors.text, marginTop: 2 },
  error: { color: colors.danger, fontSize: 13 },
  empty: { color: colors.muted, fontSize: 14 },
});
}
