import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { apiRequest } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { STATUS_COLOR } from "../constants";
import { isAllocatedToProject } from "../lib/activities";
import { startShiftWithLocation } from "../lib/shift-start";
import { useNotificationsContext } from "../notifications/NotificationsContext";
import { radius, type ThemeColors } from "../theme";
import { useTheme } from "../theme/ThemeContext";
import type { Project } from "../types";

function timeBr(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function ArrivalPrompt() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { arrival, dismissArrival, openShift, setOpenShift, state, reload } = useNotificationsContext();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedId(null);
    setError(null);
    if (arrival && !state) void reload();
  }, [arrival]);

  const candidates = useMemo(() => {
    if (!arrival || !state) return [];
    return state.projects
      .filter((project) => project.clientId === arrival.clientId)
      .filter((project) => project.status !== "concluido" && project.status !== "cancelado")
      .filter((project) => user?.isManagement || isAllocatedToProject(project, user?.collaboratorId ?? null))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [arrival, state, user?.isManagement, user?.collaboratorId]);

  const chosen: Project | undefined =
    candidates.length === 1 ? candidates[0] : candidates.find((project) => project.id === selectedId);

  async function start() {
    if (!chosen || busy) return;
    setBusy(true);
    setError(null);
    try {
      const data = await startShiftWithLocation(chosen, state?.clients ?? []);
      if (!data) return;
      setOpenShift(data);
      dismissArrival();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível iniciar a jornada.");
    } finally {
      setBusy(false);
    }
  }

  async function finishCurrent() {
    if (!openShift || busy) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/work-shifts/${openShift.id}`, { method: "PATCH" });
      setOpenShift(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível finalizar a jornada.");
    } finally {
      setBusy(false);
    }
  }

  if (!arrival) return null;

  let body: React.ReactNode;
  let actions: React.ReactNode;

  if (!state) {
    body = <ActivityIndicator color={colors.brand} style={{ marginVertical: 12 }} />;
    actions = (
      <Pressable style={styles.secondary} onPress={dismissArrival}>
        <Text style={styles.secondaryText}>Fechar</Text>
      </Pressable>
    );
  } else if (openShift) {
    body = (
      <Text style={styles.text}>
        Jornada em andamento em <Text style={styles.strong}>{openShift.projectName}</Text>. Finalize para iniciar
        outra.
      </Text>
    );
    actions = (
      <>
        <Pressable style={styles.secondary} onPress={dismissArrival} disabled={busy}>
          <Text style={styles.secondaryText}>Fechar</Text>
        </Pressable>
        <Pressable style={[styles.primary, styles.danger]} onPress={() => void finishCurrent()} disabled={busy}>
          {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryText}>Finalizar</Text>}
        </Pressable>
      </>
    );
  } else if (!candidates.length) {
    body = <Text style={styles.text}>Nenhum projeto ativo seu nesta empresa.</Text>;
    actions = (
      <Pressable style={styles.secondary} onPress={dismissArrival}>
        <Text style={styles.secondaryText}>Fechar</Text>
      </Pressable>
    );
  } else {
    body =
      candidates.length === 1 ? (
        <Text style={styles.text}>
          Deseja iniciar a jornada em <Text style={styles.strong}>{candidates[0].name}</Text>?
        </Text>
      ) : (
        <View style={{ gap: 8 }}>
          <Text style={styles.text}>Deseja iniciar a jornada? Escolha o projeto:</Text>
          {candidates.map((project) => {
            const active = project.id === selectedId;
            return (
              <Pressable
                key={project.id}
                style={[styles.option, active && styles.optionActive]}
                onPress={() => setSelectedId(project.id)}
              >
                <Ionicons
                  name={active ? "radio-button-on" : "radio-button-off"}
                  size={18}
                  color={active ? colors.brand : colors.muted}
                />
                <View style={[styles.dot, { backgroundColor: STATUS_COLOR[project.status] ?? colors.muted }]} />
                <Text style={styles.optionText} numberOfLines={2}>
                  {project.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      );
    actions = (
      <>
        <Pressable style={styles.secondary} onPress={dismissArrival} disabled={busy}>
          <Text style={styles.secondaryText}>Não</Text>
        </Pressable>
        <Pressable
          style={[styles.primary, !chosen && styles.disabled]}
          onPress={() => void start()}
          disabled={busy || !chosen}
        >
          {busy ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.primaryText}>{candidates.length === 1 ? "Sim" : "Iniciar"}</Text>
          )}
        </Pressable>
      </>
    );
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismissArrival}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.icon}>
              <Ionicons name="location" size={18} color={colors.brand} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={2}>
                Você chegou em {arrival.clientName}
              </Text>
              <Text style={styles.meta}>Chegada às {timeBr(arrival.arrivedAt)}</Text>
            </View>
          </View>
          {body}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}>{actions}</View>
        </View>
      </View>
    </Modal>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(15,23,42,0.55)",
      alignItems: "center",
      justifyContent: "center",
      padding: 20,
    },
    card: {
      width: "100%",
      maxWidth: 420,
      borderRadius: radius.lg,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.line,
      padding: 16,
      gap: 12,
    },
    header: { flexDirection: "row", alignItems: "center", gap: 10 },
    icon: {
      width: 36,
      height: 36,
      borderRadius: radius.md,
      backgroundColor: colors.chipBg,
      alignItems: "center",
      justifyContent: "center",
    },
    title: { fontSize: 16, fontWeight: "700", color: colors.navy },
    meta: { fontSize: 12, color: colors.muted, marginTop: 2 },
    text: { fontSize: 14, color: colors.text, lineHeight: 20 },
    strong: { fontWeight: "700", color: colors.text },
    option: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: radius.md,
      paddingHorizontal: 10,
      paddingVertical: 10,
      backgroundColor: colors.control,
    },
    optionActive: { borderColor: colors.brand },
    optionText: { flex: 1, fontSize: 14, fontWeight: "600", color: colors.text },
    dot: { width: 8, height: 8, borderRadius: 999 },
    actions: { flexDirection: "row", gap: 8 },
    primary: {
      flex: 1,
      minHeight: 44,
      borderRadius: radius.md,
      backgroundColor: colors.brand,
      alignItems: "center",
      justifyContent: "center",
    },
    danger: { backgroundColor: colors.danger },
    primaryText: { color: colors.white, fontWeight: "700" },
    secondary: {
      flex: 1,
      minHeight: 44,
      borderRadius: radius.md,
      backgroundColor: colors.secondaryBtn,
      alignItems: "center",
      justifyContent: "center",
    },
    secondaryText: { color: colors.navy, fontWeight: "700" },
    disabled: { opacity: 0.5 },
    error: { color: colors.danger, fontSize: 13 },
  });
}
