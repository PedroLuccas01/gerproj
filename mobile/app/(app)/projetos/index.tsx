import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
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
import { apiRequest } from "../../../src/api/client";
import { useAuth } from "../../../src/auth/AuthContext";
import { STATUS_OPTIONS } from "../../../src/constants";
import { useAppData } from "../../../src/hooks/useAppData";
import { isAllocatedToProject, STATUS_LABEL } from "../../../src/lib/activities";
import { addDaysIso, formatBr, todayIso } from "../../../src/lib/dates";
import { parseBRL } from "../../../src/lib/money";
import type { Project, ProjectStatus } from "../../../src/types";
import type { ThemeColors } from "../../../src/theme";
import { useTheme } from "../../../src/theme/ThemeContext";
import { ChoiceRow, Field, FormModal } from "../../../src/ui/FormModal";
import { IconAction } from "../../../src/ui/IconAction";

type Draft = {
  name: string;
  description: string;
  clientId: string;
  leaderId: string;
  durationDays: string;
  status: ProjectStatus;
  startDate: string;
  notes: string;
  teamIds: string[];
  budget: string;
  budgetAutomacao: string;
  budgetMecanica: string;
  budgetHardware: string;
  budgetSoftware: string;
};

function emptyDraft(): Draft {
  return {
    name: "",
    description: "",
    clientId: "",
    leaderId: "",
    durationDays: "30",
    status: "planejamento",
    startDate: todayIso(),
    notes: "",
    teamIds: [],
    budget: "",
    budgetAutomacao: "",
    budgetMecanica: "",
    budgetHardware: "",
    budgetSoftware: "",
  };
}

function toDraft(project: Project): Draft {
  return {
    name: project.name,
    description: project.description ?? "",
    clientId: project.clientId ?? "",
    leaderId: project.leaderId ?? "",
    durationDays: String(project.durationDays || 30),
    status: project.status,
    startDate: project.startDate?.slice(0, 10) || todayIso(),
    notes: project.notes ?? "",
    teamIds: [...(project.teamIds ?? [])],
    budget: project.budget ? String(project.budget).replace(".", ",") : "",
    budgetAutomacao: project.budgetByArea?.automacao
      ? String(project.budgetByArea.automacao).replace(".", ",")
      : "",
    budgetMecanica: project.budgetByArea?.mecanica
      ? String(project.budgetByArea.mecanica).replace(".", ",")
      : "",
    budgetHardware: project.budgetByArea?.hardware
      ? String(project.budgetByArea.hardware).replace(".", ",")
      : "",
    budgetSoftware: project.budgetByArea?.software
      ? String(project.budgetByArea.software).replace(".", ",")
      : "",
  };
}

export default function ProjetosListScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const router = useRouter();
  const { state, loading, error, reload } = useAppData(Boolean(user));
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const canManage = Boolean(user?.isManagement);

  const clients = useMemo(
    () => [...(state?.clients ?? [])].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [state?.clients],
  );

  const people = useMemo(
    () =>
      [...(state?.collaborators ?? [])]
        .filter((item) => item.active !== false)
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [state?.collaborators],
  );

  const projects = useMemo(() => {
    const list = state?.projects ?? [];
    const q = query.trim().toLowerCase();
    return list
      .filter((project) => {
        if (user?.isManagement) return true;
        return isAllocatedToProject(project, user?.collaboratorId ?? null);
      })
      .filter((project) => !q || project.name.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [state?.projects, query, user?.collaboratorId, user?.isManagement]);

  function startCreate() {
    setEditing(null);
    setDraft(emptyDraft());
    setOpen(true);
  }

  function startEdit(project: Project) {
    setEditing(project);
    setDraft(toDraft(project));
    setOpen(true);
  }

  function toggleTeam(id: string) {
    setDraft((prev) => ({
      ...prev,
      teamIds: prev.teamIds.includes(id)
        ? prev.teamIds.filter((item) => item !== id)
        : [...prev.teamIds, id],
    }));
  }

  async function save() {
    if (!draft.name.trim()) {
      setMessage("Nome do projeto e obrigatorio.");
      return;
    }
    const durationDays = Math.max(1, Number(draft.durationDays) || 30);
    const startDate = draft.startDate.slice(0, 10) || todayIso();
    const endDate = addDaysIso(startDate, durationDays);
    const body = {
      name: draft.name.trim(),
      description: draft.description.trim(),
      clientId: draft.clientId || null,
      leaderId: draft.leaderId || null,
      durationDays,
      status: draft.status,
      startDate,
      endDate,
      budget: parseBRL(draft.budget),
      budgetByArea: {
        automacao: parseBRL(draft.budgetAutomacao),
        mecanica: parseBRL(draft.budgetMecanica),
        hardware: parseBRL(draft.budgetHardware),
        software: parseBRL(draft.budgetSoftware),
      },
      teamIds: draft.teamIds,
      notes: draft.notes.trim(),
    };

    setSaving(true);
    setMessage(null);
    try {
      if (editing) {
        await apiRequest(`/api/projects/${editing.id}`, { method: "PATCH", body });
        setOpen(false);
        await reload();
        setMessage("Projeto atualizado.");
      } else {
        const created = await apiRequest<Project>("/api/projects", { method: "POST", body });
        setOpen(false);
        await reload();
        setMessage("Projeto criado.");
        if (created?.id) router.push(`/projetos/${created.id}` as never);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Falha ao salvar");
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(project: Project) {
    Alert.alert("Excluir projeto", `Excluir ${project.name}? Esta acao nao pode ser desfeita.`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await apiRequest(`/api/projects/${project.id}`, { method: "DELETE" });
              await reload();
              setMessage("Projeto excluido.");
            } catch (err) {
              setMessage(err instanceof Error ? err.message : "Falha ao excluir");
            }
          })();
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} />}
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Projetos</Text>
          </View>
          {canManage ? (
            <IconAction name="add" label="Novo" variant="primary" onPress={startCreate} />
          ) : null}
        </View>

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar projeto"
          placeholderTextColor={colors.muted}
          style={styles.search}
        />

        {message ? <Text style={styles.message}>{message}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading && !state ? <ActivityIndicator color={colors.navy} /> : null}
        {!loading && projects.length === 0 ? (
          <Text style={styles.empty}>Nenhum projeto encontrado.</Text>
        ) : null}

        {projects.map((project) => (
          <View key={project.id} style={styles.card}>
            <Pressable onPress={() => router.push(`/projetos/${project.id}` as never)}>
              <Text style={styles.cardTitle}>{project.name}</Text>
              <Text style={styles.cardMeta}>
                {STATUS_LABEL[project.status] ?? project.status}
                {" | "}
                {formatBr(project.startDate)}
                {" a "}
                {formatBr(project.endDate)}
              </Text>
              {project.description ? (
                <Text style={styles.cardDesc} numberOfLines={2}>
                  {project.description}
                </Text>
              ) : null}
              <Text style={styles.link}>Abrir cronograma</Text>
            </Pressable>
            {canManage ? (
              <View style={styles.iconActions}>
                <IconAction name="edit" label="Editar" onPress={() => startEdit(project)} />
                <IconAction
                  name="delete"
                  label="Excluir"
                  variant="danger"
                  onPress={() => confirmDelete(project)}
                />
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>

      <FormModal
        open={open}
        title={editing ? "Editar projeto" : "Novo projeto"}
        onClose={() => setOpen(false)}
        onSubmit={() => void save()}
        submitting={saving}
      >
        <Field label="Nome" value={draft.name} onChangeText={(name) => setDraft((prev) => ({ ...prev, name }))} />
        <Field
          label="Descricao"
          value={draft.description}
          onChangeText={(description) => setDraft((prev) => ({ ...prev, description }))}
          multiline
        />
        <ChoiceRow
          label="Status"
          value={draft.status}
          onChange={(status) => setDraft((prev) => ({ ...prev, status: status as ProjectStatus }))}
          options={STATUS_OPTIONS.map((item) => ({ value: item.value, label: item.label }))}
        />
        <Field
          label="Inicio (AAAA-MM-DD)"
          value={draft.startDate}
          onChangeText={(startDate) => setDraft((prev) => ({ ...prev, startDate }))}
        />
        <Field
          label="Duracao (dias)"
          value={draft.durationDays}
          onChangeText={(durationDays) => setDraft((prev) => ({ ...prev, durationDays }))}
          keyboardType="numeric"
        />
        <ChoiceRow
          label="Cliente"
          value={draft.clientId || "__none__"}
          onChange={(clientId) =>
            setDraft((prev) => ({ ...prev, clientId: clientId === "__none__" ? "" : clientId }))
          }
          options={[
            { value: "__none__", label: "Sem cliente" },
            ...clients.map((client) => ({ value: client.id, label: client.name })),
          ]}
        />
        <ChoiceRow
          label="Lider"
          value={draft.leaderId || "__none__"}
          onChange={(leaderId) =>
            setDraft((prev) => ({ ...prev, leaderId: leaderId === "__none__" ? "" : leaderId }))
          }
          options={[
            { value: "__none__", label: "Sem lider" },
            ...people.map((person) => ({ value: person.id, label: person.name })),
          ]}
        />
        <View style={styles.teamBlock}>
          <Text style={styles.teamLabel}>Equipe</Text>
          <View style={styles.teamWrap}>
            {people.map((person) => {
              const active = draft.teamIds.includes(person.id);
              return (
                <Pressable
                  key={person.id}
                  style={[styles.teamChip, active && styles.teamChipActive]}
                  onPress={() => toggleTeam(person.id)}
                >
                  <Text style={[styles.teamChipText, active && styles.teamChipTextActive]}>
                    {person.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <Field
          label="Orcamento total"
          value={draft.budget}
          onChangeText={(budget) => setDraft((prev) => ({ ...prev, budget }))}
          keyboardType="numeric"
        />
        <Field
          label="Orcamento Automacao"
          value={draft.budgetAutomacao}
          onChangeText={(budgetAutomacao) => setDraft((prev) => ({ ...prev, budgetAutomacao }))}
          keyboardType="numeric"
        />
        <Field
          label="Orcamento Mecanica"
          value={draft.budgetMecanica}
          onChangeText={(budgetMecanica) => setDraft((prev) => ({ ...prev, budgetMecanica }))}
          keyboardType="numeric"
        />
        <Field
          label="Orcamento Hardware"
          value={draft.budgetHardware}
          onChangeText={(budgetHardware) => setDraft((prev) => ({ ...prev, budgetHardware }))}
          keyboardType="numeric"
        />
        <Field
          label="Orcamento Software"
          value={draft.budgetSoftware}
          onChangeText={(budgetSoftware) => setDraft((prev) => ({ ...prev, budgetSoftware }))}
          keyboardType="numeric"
        />
        <Field
          label="Observacoes"
          value={draft.notes}
          onChangeText={(notes) => setDraft((prev) => ({ ...prev, notes }))}
          multiline
        />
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
  subtitle: { fontSize: 14, color: colors.muted, marginBottom: 4 },
  addBtn: {
    backgroundColor: colors.brand,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  addText: { color: colors.white, fontWeight: "700" },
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
    gap: 6,
  },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  cardMeta: { fontSize: 12, color: colors.muted, marginTop: 4 },
  cardDesc: { fontSize: 13, color: colors.text, marginTop: 6 },
  link: { marginTop: 8, color: colors.navy, fontWeight: "700", fontSize: 13 },
  iconActions: { flexDirection: "row", gap: 6, marginTop: 8, justifyContent: "flex-end" },
  empty: { color: colors.muted, fontSize: 14 },
  message: { color: colors.success, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
  teamBlock: { gap: 6 },
  teamLabel: { fontSize: 13, fontWeight: "700", color: colors.text },
  teamWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  teamChip: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.page,
  },
  teamChipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  teamChipText: { fontSize: 12, fontWeight: "600", color: colors.text },
  teamChipTextActive: { color: colors.white },
});
}
