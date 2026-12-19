import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import { AREA_LABEL } from "../../src/constants";
import { useAppData } from "../../src/hooks/useAppData";
import { t } from "../../src/i18n";
import { formatDateTimeBr } from "../../src/lib/dates";
import { formatDistance } from "../../src/lib/geo";
import { defaultSchedule, type AllowanceEntry, type ScheduleDay } from "../../src/lib/labor";
import { formatBRL, parseBRL } from "../../src/lib/money";
import type { ThemeColors } from "../../src/theme";
import { useTheme } from "../../src/theme/ThemeContext";
import { ChoiceRow, Field, FormModal } from "../../src/ui/FormModal";
import { IconAction } from "../../src/ui/IconAction";

type Tab = "salarios" | "jornadas";

type LaborItem = {
  id: string;
  collaboratorId: string;
  name?: string;
  role?: string;
  area?: string;
  salary: number;
  entries?: AllowanceEntry[];
  days?: ScheduleDay[];
  summary?: {
    hourlyCost?: number;
    dailyCost?: number;
    weeklyDays?: number;
    weeklyHours?: number;
    salaryHourly?: number;
  };
};

type ShiftItem = {
  id: string;
  collaboratorName: string;
  projectName: string;
  startedAt: string;
  endedAt: string | null;
  arrivedAt?: string | null;
  startedOutside?: boolean;
  startDistance?: number | null;
  exitedAt?: string | null;
  autoEndAt?: string | null;
  endReason?: string | null;
  hours: number | null;
  cost: number | null;
};

function endReasonLabel(reason: string | null | undefined) {
  if (reason === "site_exit") return "Finalizada automaticamente ao sair do raio";
  if (reason === "midnight") return "Finalizada automaticamente na virada do dia";
  return null;
}

function timeBr(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function arrivalGap(arrivedAt: string, startedAt: string) {
  const minutes = Math.max(0, Math.round((new Date(startedAt).getTime() - new Date(arrivedAt).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")} min` : `${h} h`;
}

type Draft = {
  collaboratorId: string;
  salary: string;
  transport: string;
  meal: string;
  days: ScheduleDay[];
};

function emptyDraft(days: ScheduleDay[]): Draft {
  return {
    collaboratorId: "",
    salary: "",
    transport: "",
    meal: "",
    days,
  };
}

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export default function CustosScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const { state } = useAppData(Boolean(user?.isAdmin));
  const [tab, setTab] = useState<Tab>("salarios");
  const [items, setItems] = useState<LaborItem[]>([]);
  const [settingsDays, setSettingsDays] = useState<ScheduleDay[]>(defaultSchedule());
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [month, setMonth] = useState(currentMonth());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<LaborItem | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft(defaultSchedule()));
  const [saving, setSaving] = useState(false);

  const availableCollaborators = useMemo(() => {
    const used = new Set(items.map((item) => item.collaboratorId));
    return (state?.collaborators ?? [])
      .filter((person) => (editing ? person.id === editing.collaboratorId||!used.has(person.id) : !used.has(person.id)))
      .filter((person) => person.active !== false)
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [items, state?.collaborators, editing]);

  const loadCosts = useCallback(async () => {
    if (!user?.isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ items: LaborItem[]; settings?: { days: ScheduleDay[] } }>(
        "/api/labor-costs",
      );
      setItems(data.items ?? []);
      if (data.settings?.days?.length) setSettingsDays(data.settings.days);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar custos");
    } finally {
      setLoading(false);
    }
  }, [user?.isAdmin]);

  const loadShifts = useCallback(async () => {
    if (!user?.isAdmin) return;
    try {
      const data = await apiRequest<{ items: ShiftItem[] }>(`/api/work-shifts?month=${month}`);
      setShifts(data.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar jornadas");
    }
  }, [user?.isAdmin, month]);

  useEffect(() => {
    void loadCosts();
  }, [loadCosts]);

  useEffect(() => {
    if (tab === "jornadas") void loadShifts();
  }, [tab, loadShifts]);

  function startCreate() {
    setEditing(null);
    setDraft(emptyDraft(settingsDays.map((day) => ({ ...day }))));
    setOpen(true);
  }

  function startEdit(item: LaborItem) {
    setEditing(item);
    const transport = item.entries?.find((entry) => entry.type === "transporte")?.amount;
    const meal = item.entries?.find((entry) => entry.type === "refeicao")?.amount;
    setDraft({
      collaboratorId: item.collaboratorId,
      salary: String(item.salary).replace(".", ","),
      transport: transport ? String(transport).replace(".", ",") : "",
      meal: meal ? String(meal).replace(".", ",") : "",
      days: (item.days?.length ? item.days : settingsDays).map((day) => ({ ...day })),
    });
    setOpen(true);
  }

  async function save() {
    const salary = parseBRL(draft.salary);
    if (salary <= 0) {
      setMessage("Informe o salario mensal.");
      return;
    }
    if (!editing && !draft.collaboratorId) {
      setMessage("Selecione o colaborador.");
      return;
    }
    const entries: AllowanceEntry[] = [];
    const transport = parseBRL(draft.transport);
    const meal = parseBRL(draft.meal);
    if (transport > 0) entries.push({ type: "transporte", amount: transport });
    if (meal > 0) entries.push({ type: "refeicao", amount: meal });

    setSaving(true);
    setMessage(null);
    try {
      const body = {
        salary,
        entries,
        days: draft.days,
        ...(editing ? {} : { collaboratorId: draft.collaboratorId }),
      };
      if (editing) {
        await apiRequest(`/api/labor-costs/${editing.id}`, { method: "PATCH", body });
      } else {
        await apiRequest("/api/labor-costs", { method: "POST", body });
      }
      setOpen(false);
      await loadCosts();
      setMessage(editing ? "Custo atualizado." : "Custo criado.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Falha ao salvar");
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(item: LaborItem) {
    Alert.alert("Excluir custo", `Remover o custo de ${item.name}?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await apiRequest(`/api/labor-costs/${item.id}`, { method: "DELETE" });
              await loadCosts();
              setMessage("Custo excluido.");
            } catch (err) {
              setMessage(err instanceof Error ? err.message : "Falha ao excluir");
            }
          })();
        },
      },
    ]);
  }

  if (!user?.isAdmin) {
    return (
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <View style={styles.content}>
          <Text style={styles.title}>Custos</Text>
          <Text style={styles.subtitle}>{t.acessoAdmin}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => {
              void loadCosts();
              if (tab === "jornadas") void loadShifts();
            }}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Custos</Text>
          </View>
          {tab === "salarios" ? (
            <IconAction name="add" label="Novo" variant="primary" onPress={startCreate} />
          ) : null}
        </View>

        <View style={styles.tabs}>
          <Pressable
            style={[styles.tab, tab === "salarios" && styles.tabActive]}
            onPress={() => setTab("salarios")}
          >
            <Text style={[styles.tabText, tab === "salarios" && styles.tabTextActive]}>Salarios</Text>
          </Pressable>
          <Pressable
            style={[styles.tab, tab === "jornadas" && styles.tabActive]}
            onPress={() => setTab("jornadas")}
          >
            <Text style={[styles.tabText, tab === "jornadas" && styles.tabTextActive]}>Jornadas</Text>
          </Pressable>
        </View>

        {message ? <Text style={styles.message}>{message}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {tab === "salarios" ? (
          <>
            {loading && items.length === 0 ? <ActivityIndicator color={colors.navy} /> : null}
            {!loading && items.length === 0 ? (
              <Text style={styles.empty}>Nenhum custo cadastrado.</Text>
            ) : null}
            {items.map((item) => {
              const entriesLabel = (item.entries ?? [])
                .map((entry) =>
                  `${entry.type === "refeicao" ? "Refeicao" : "Transporte"} ${formatBRL(entry.amount)}`,
                )
                .join(" | ");
              return (
                <View key={item.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{item.name||"Colaborador"}</Text>
                  {item.role ? <Text style={styles.meta}>{item.role}</Text> : null}
                  {item.area ? (
                    <Text style={styles.meta}>Area: {AREA_LABEL[item.area] ?? item.area}</Text>
                  ) : null}
                  <Text style={styles.line}>Salario: {formatBRL(item.salary)}</Text>
                  <Text style={styles.line}>
                    Lancamentos: {entriesLabel||"-"}
                  </Text>
                  <Text style={styles.line}>
                    Jornada: {item.summary?.weeklyDays ?? "-"} dias | {item.summary?.weeklyHours ?? "-"}{" "}
                    h/semana
                  </Text>
                  <Text style={styles.line}>
                    Hora (salario): {formatBRL(item.summary?.salaryHourly ?? item.summary?.hourlyCost)}
                  </Text>
                  <Text style={styles.line}>
                    Dia (com lancamentos): {formatBRL(item.summary?.dailyCost)}
                  </Text>
                  <View style={styles.iconActions}>
                    <IconAction name="edit" label="Editar" onPress={() => startEdit(item)} />
                    <IconAction
                      name="delete"
                      label="Excluir"
                      variant="danger"
                      onPress={() => confirmDelete(item)}
                    />
                  </View>
                </View>
              );
            })}
          </>
        ) : (
          <>
            <TextInput
              value={month}
              onChangeText={setMonth}
              placeholder="AAAA-MM"
              placeholderTextColor={colors.muted}
              style={styles.search}
            />
            <Pressable style={styles.addBtn} onPress={() => void loadShifts()}>
              <Text style={styles.addText}>Filtrar mes</Text>
            </Pressable>
            {!shifts.length ? <Text style={styles.empty}>Nenhuma jornada neste mes.</Text> : null}
            {shifts.map((shift) => (
              <View key={shift.id} style={styles.card}>
                <Text style={styles.cardTitle}>{shift.collaboratorName}</Text>
                <Text style={styles.meta}>{shift.projectName}</Text>
                {shift.arrivedAt && !shift.startedOutside ? (
                  <Text style={styles.line}>
                    Chegou no local às {timeBr(shift.arrivedAt)} · iniciou às {timeBr(shift.startedAt)} (
                    {arrivalGap(shift.arrivedAt, shift.startedAt)} depois)
                  </Text>
                ) : null}
                {shift.startedOutside ? (
                  <Text style={[styles.line, { color: colors.danger }]}>
                    Iniciada fora da empresa
                    {shift.startDistance != null ? ` (${formatDistance(shift.startDistance)})` : ""}
                  </Text>
                ) : null}
                <Text style={styles.line}>Inicio: {formatDateTimeBr(shift.startedAt)}</Text>
                {shift.exitedAt ? (
                  <Text style={styles.line}>Saiu do raio da empresa: {formatDateTimeBr(shift.exitedAt)}</Text>
                ) : null}
                <Text style={styles.line}>
                  Fim: {shift.endedAt ? formatDateTimeBr(shift.endedAt) : "Em andamento"}
                </Text>
                {endReasonLabel(shift.endReason) ? (
                  <Text style={[styles.line, { color: colors.danger }]}>{endReasonLabel(shift.endReason)}</Text>
                ) : null}
                <Text style={styles.line}>
                  Horas: {shift.hours != null ? shift.hours.toFixed(2) : "-"} | Custo:{" "}
                  {formatBRL(shift.cost ?? 0)}
                </Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>

      <FormModal
        open={open}
        title={editing ? "Editar custo" : "Novo custo"}
        onClose={() => setOpen(false)}
        onSubmit={() => void save()}
        submitting={saving}
      >
        {!editing ? (
          <ChoiceRow
            label="Colaborador"
            value={draft.collaboratorId}
            onChange={(collaboratorId) => setDraft((prev) => ({ ...prev, collaboratorId }))}
            options={availableCollaborators.map((person) => ({
              value: person.id,
              label: person.name,
            }))}
          />
        ) : (
          <Text style={styles.meta}>{editing.name}</Text>
        )}
        <Field
          label="Salario mensal"
          value={draft.salary}
          onChangeText={(salary) => setDraft((prev) => ({ ...prev, salary }))}
          keyboardType="numeric"
        />
        <Field
          label="Transporte (opcional)"
          value={draft.transport}
          onChangeText={(transport) => setDraft((prev) => ({ ...prev, transport }))}
          keyboardType="numeric"
        />
        <Field
          label="Refeicao (opcional)"
          value={draft.meal}
          onChangeText={(meal) => setDraft((prev) => ({ ...prev, meal }))}
          keyboardType="numeric"
        />
        <Text style={styles.meta}>
          A grade de jornada usa o padrao da empresa (mesmas regras do web).
        </Text>
      </FormModal>
    </SafeAreaView>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.page },
  content: { padding: 16, paddingBottom: 40, gap: 10 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontSize: 24, fontWeight: "700", color: colors.navy },
  subtitle: { fontSize: 14, color: colors.muted },
  addBtn: {
    backgroundColor: colors.brand,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignSelf: "flex-start",
  },
  addText: { color: colors.white, fontWeight: "700" },
  tabs: { flexDirection: "row", gap: 8 },
  tab: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    paddingVertical: 10,
    alignItems: "center",
  },
  tabActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  tabText: { fontWeight: "700", color: colors.text },
  tabTextActive: { color: colors.white },
  search: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.card,
    color: colors.text,
  },
  card: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 14,
    gap: 4,
  },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  meta: { fontSize: 12, color: colors.muted },
  line: { fontSize: 13, color: colors.text, fontWeight: "600" },
  iconActions: { flexDirection: "row", gap: 6, marginTop: 8, justifyContent: "flex-end" },
  message: { color: colors.success, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
  empty: { color: colors.muted, fontSize: 14 },
});
}
