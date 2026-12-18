import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { Stack, useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  apiRequest,
  uploadProjectFile,
  type UploadedAttachment,
} from "../../../src/api/client";
import { useAuth } from "../../../src/auth/AuthContext";
import { API_URL } from "../../../src/config";
import { AREA_LABEL, PHASE_LABEL, PHASES, TASK_PROGRESS } from "../../../src/constants";
import { useAppData } from "../../../src/hooks/useAppData";
import { STATUS_LABEL } from "../../../src/lib/activities";
import { formatBr, formatDateTimeBr, todayIso } from "../../../src/lib/dates";
import { formatBRL } from "../../../src/lib/money";
import { scheduleProgress } from "../../../src/lib/schedule-progress";
import { classifyTaskVisual, taskProgressStatus } from "../../../src/lib/task-visual";
import type { Task } from "../../../src/types";
import type { ThemeColors } from "../../../src/theme";
import { useTheme } from "../../../src/theme/ThemeContext";
import { ChoiceRow, Field, FormModal } from "../../../src/ui/FormModal";
import { IconAction } from "../../../src/ui/IconAction";

type ShareInfo = {
  token: string;
  login: string;
  expiresAt: string;
  revokedAt?: string | null;
};

type Tab = "detalhes" | "cronograma" | "comentarios";

type HistoryAttachment = {
  id: string;
  name: string;
  url: string;
  mime?: string;
};

type HistoryItem = {
  id: string;
  content: string;
  authorId: string;
  authorName: string;
  createdAt: string;
  taskId: string | null;
  attachments?: HistoryAttachment[];
};

function isImageAttachment(mime?: string, name?: string) {
  if (mime?.startsWith("image/")) return true;
  return Boolean(name && /\.(png | jpe?g | gif | webp | bmp)$/i.test(name));
}

type TaskDraft = {
  name: string;
  phase: string;
  parentId: string;
  startDate: string;
  endDate: string;
  durationDays: string;
  progress: number;
  assigneeIds: string[];
};

function emptyTaskDraft(phase = "desenvolvimento"): TaskDraft {
  return {
    name: "",
    phase,
    parentId: "",
    startDate: todayIso(),
    endDate: todayIso(),
    durationDays: "1",
    progress: 0,
    assigneeIds: [],
  };
}

export default function ProjetoDetailScreen() {
  const { colors, theme } = useTheme();
  const styles = useMemo(() => makeStyles(colors, theme), [colors, theme]);
  const { id, tab: tabParam } = useLocalSearchParams<{ id: string; tab?: string }>();
  const navigation = useNavigation();
  const { user } = useAuth();
  const { state, loading, error, reload } = useAppData(Boolean(user));
  const initialTab: Tab =
    tabParam === "cronograma" || tabParam === "comentarios" || tabParam === "detalhes"
      ? tabParam
      : "detalhes";
  const [tab, setTab] = useState<Tab>(initialTab);

  useEffect(() => {
    if (tabParam === "cronograma" || tabParam === "comentarios" || tabParam === "detalhes") {
      setTab(tabParam);
      if (tabParam === "comentarios") setCommentTaskId(null);
    }
  }, [tabParam]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [pendingFiles, setPendingFiles] = useState<UploadedAttachment[]>([]);
  const [sending, setSending] = useState(false);
  const [editingComment, setEditingComment] = useState<HistoryItem | null>(null);
  const [editContent, setEditContent] = useState("");
  const [taskOpen, setTaskOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskDraft, setTaskDraft] = useState<TaskDraft>(emptyTaskDraft());
  const [taskSaving, setTaskSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [share, setShare] = useState<ShareInfo | null>(null);
  const [sharePassword, setSharePassword] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [commentTaskId, setCommentTaskId] = useState<string | null>(null);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const [viewerName, setViewerName] = useState("");

  const canManage = Boolean(user?.isManagement);

  useLayoutEffect(() => {
    const parent = navigation.getParent();
    parent?.setOptions({ headerShown: false });
    return () => parent?.setOptions({ headerShown: true });
  }, [navigation]);

  const project = useMemo(
    () => state?.projects.find((item) => item.id === id) ?? null,
    [state?.projects, id],
  );

  const people = useMemo(
    () =>
      [...(state?.collaborators ?? [])]
        .filter((item) => item.active !== false)
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [state?.collaborators],
  );

  const tasks = useMemo(() => {
    const list = (state?.tasks ?? []).filter((task) => task.projectId === id);
    return [...list].sort((a, b) => a.seq - b.seq||a.name.localeCompare(b.name, "pt-BR"));
  }, [state?.tasks, id]);

  const phaseGroups = useMemo(
    () =>
      PHASES.map((phase) => ({
        phase,
        roots: tasks
          .filter((task) => task.phase === phase && !task.parentId)
          .sort((a, b) => a.seq - b.seq||a.name.localeCompare(b.name, "pt-BR")),
      })).filter((group) => group.roots.length > 0||canManage),
    [tasks, canManage],
  );

  async function loadHistory(taskId: string | null = commentTaskId) {
    if (!id) return;
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const params = new URLSearchParams();
      if (taskId) params.set("taskId", taskId);
      else params.set("scope", "project");
      const qs = params.toString();
      const data = await apiRequest<{ items: HistoryItem[] }>(
        `/api/projects/${id}/history${qs ? `?${qs}` : ""}`,
      );
      setHistory(data.items ?? []);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Erro ao carregar comentarios");
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => {
    if (tab === "comentarios") void loadHistory(commentTaskId);
  }, [tab, id, commentTaskId]);

  function openTaskComments(task: Task) {
    setCommentTaskId(task.id);
    setTab("comentarios");
  }

  function openProjectComments() {
    setCommentTaskId(null);
    setTab("comentarios");
  }

  useEffect(() => {
    if (!canManage||!id) return;
    void (async () => {
      try {
        const data = await apiRequest<{ share: ShareInfo | null }>(`/api/projects/${id}/share`);
        setShare(data.share ?? null);
      } catch {
        setShare(null);
      }
    })();
  }, [canManage, id]);

  async function createShare() {
    if (!id) return;
    setShareBusy(true);
    setMessage(null);
    try {
      const data = await apiRequest<{ share: ShareInfo; password?: string }>(
        `/api/projects/${id}/share`,
        { method: "POST" },
      );
      setShare(data.share);
      setSharePassword(data.password ?? null);
      setMessage("Link de compartilhamento gerado.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Falha ao gerar link");
    } finally {
      setShareBusy(false);
    }
  }

  async function revokeShare() {
    if (!id) return;
    setShareBusy(true);
    try {
      await apiRequest(`/api/projects/${id}/share`, { method: "DELETE" });
      setShare(null);
      setSharePassword(null);
      setMessage("Link revogado.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Falha ao revogar link");
    } finally {
      setShareBusy(false);
    }
  }

  async function shareLink() {
    if (!share?.token) return;
    const url = `${API_URL}/c/${share.token}`;
    await Share.share({
      message: sharePassword
        ? `Cronograma: ${url}\nLogin: ${share.login}\nSenha: ${sharePassword}`
        : `Cronograma: ${url}\nLogin: ${share.login}`,
    });
  }

  function childrenOf(parentId: string) {
    return tasks
      .filter((task) => task.parentId === parentId)
      .sort((a, b) => a.seq - b.seq||a.name.localeCompare(b.name, "pt-BR"));
  }

  function canUpdateProgress(task: Task, hasChildren: boolean) {
    if (hasChildren) return false;
    if (canManage) return true;
    return Boolean(user?.collaboratorId && task.assigneeIds.includes(user.collaboratorId));
  }

  function startCreateTask(phase: string, parentId = "") {
    setEditingTask(null);
    setTaskDraft({ ...emptyTaskDraft(phase), parentId });
    setTaskOpen(true);
  }

  function startEditTask(task: Task) {
    setEditingTask(task);
    setTaskDraft({
      name: task.name,
      phase: task.phase,
      parentId: task.parentId ?? "",
      startDate: task.startDate?.slice(0, 10)||todayIso(),
      endDate: task.endDate?.slice(0, 10)||todayIso(),
      durationDays: String(task.durationDays||1),
      progress: task.progress ?? 0,
      assigneeIds: [...(task.assigneeIds ?? [])],
    });
    setTaskOpen(true);
  }

  async function saveTask() {
    if (!id) return;
    if (!taskDraft.name.trim()) {
      setMessage("Nome da tarefa e obrigatorio.");
      return;
    }
    setTaskSaving(true);
    setMessage(null);
    try {
      if (editingTask) {
        await apiRequest(`/api/tasks/${editingTask.id}`, {
          method: "PATCH",
          body: {
            name: taskDraft.name.trim(),
            phase: taskDraft.phase,
            parentId: taskDraft.parentId||null,
            startDate: taskDraft.startDate.slice(0, 10),
            endDate: taskDraft.endDate.slice(0, 10),
            durationDays: Math.max(1, Number(taskDraft.durationDays)||1),
            progress: taskDraft.progress,
            assigneeIds: taskDraft.assigneeIds,
          },
        });
        setMessage("Tarefa atualizada.");
      } else {
        const created = await apiRequest<Task>("/api/tasks", {
          method: "POST",
          body: {
            projectId: id,
            phase: taskDraft.phase,
            parentId: taskDraft.parentId||null,
            name: taskDraft.name.trim(),
          },
        });
        await apiRequest(`/api/tasks/${created.id}`, {
          method: "PATCH",
          body: {
            startDate: taskDraft.startDate.slice(0, 10),
            endDate: taskDraft.endDate.slice(0, 10),
            durationDays: Math.max(1, Number(taskDraft.durationDays)||1),
            progress: taskDraft.progress,
            assigneeIds: taskDraft.assigneeIds,
          },
        });
        setMessage("Tarefa criada.");
      }
      setTaskOpen(false);
      await reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Falha ao salvar tarefa");
    } finally {
      setTaskSaving(false);
    }
  }

  async function setProgress(task: Task, progress: number) {
    try {
      await apiRequest(`/api/tasks/${task.id}/toggle`, {
        method: "POST",
        body: { progress },
      });
      await reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Falha ao atualizar progresso");
    }
  }

  function confirmDeleteTask(task: Task) {
    Alert.alert("Excluir tarefa", `Excluir "${task.name}"?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await apiRequest(`/api/tasks/${task.id}`, { method: "DELETE" });
              await reload();
              setMessage("Tarefa excluida.");
            } catch (err) {
              setMessage(err instanceof Error ? err.message : "Falha ao excluir");
            }
          })();
        },
      },
    ]);
  }

  function toggleAssignee(personId: string) {
    setTaskDraft((prev) => ({
      ...prev,
      assigneeIds: prev.assigneeIds.includes(personId)
        ? prev.assigneeIds.filter((item) => item !== personId)
        : [...prev.assigneeIds, personId],
    }));
  }

  async function pickAndUpload(fromCamera: boolean) {
    if (!id) return;
    setHistoryError(null);
    try {
      const permission = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setHistoryError("Permissao de camera/galeria negada.");
        return;
      }

      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            quality: 0.7,
            allowsMultipleSelection: true,
            selectionLimit: 3,
          });
      if (result.canceled||!result.assets.length) return;

      setSending(true);
      const uploaded: UploadedAttachment[] = [];
      for (const asset of result.assets.slice(0, 3)) {
        const name = asset.fileName||`foto-${Date.now()}.jpg`;
        const type = asset.mimeType||"image/jpeg";
        uploaded.push(await uploadProjectFile(id, { uri: asset.uri, name, type }));
      }
      setPendingFiles((prev) => [...prev, ...uploaded].slice(0, 5));
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Falha ao anexar foto");
    } finally {
      setSending(false);
    }
  }

  async function sendComment() {
    const content = comment.trim();
    if ((!content && !pendingFiles.length)||!id) return;
    setSending(true);
    setHistoryError(null);
    try {
      await apiRequest(`/api/projects/${id}/history`, {
        method: "POST",
        body: {
          content: content||"Anexo enviado",
          attachments: pendingFiles,
          taskId: commentTaskId,
        },
      });
      setComment("");
      setPendingFiles([]);
      await loadHistory(commentTaskId);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Erro ao enviar comentario");
    } finally {
      setSending(false);
    }
  }

  async function saveCommentEdit() {
    if (!editingComment||!id) return;
    setSending(true);
    setHistoryError(null);
    try {
      await apiRequest(`/api/projects/${id}/history/${editingComment.id}`, {
        method: "PATCH",
        body: { content: editContent.trim() },
      });
      setEditingComment(null);
      setEditContent("");
      await loadHistory(commentTaskId);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Erro ao editar comentario");
    } finally {
      setSending(false);
    }
  }

  function confirmDeleteComment(item: HistoryItem) {
    Alert.alert("Excluir comentario", "Remover este comentario?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await apiRequest(`/api/projects/${id}/history/${item.id}`, { method: "DELETE" });
              await loadHistory(commentTaskId);
            } catch (err) {
              setHistoryError(err instanceof Error ? err.message : "Erro ao excluir");
            }
          })();
        },
      },
    ]);
  }

  function renderTaskCard(task: Task, nested = false) {
    const kids = childrenOf(task.id);
    const hasChildren = kids.length > 0;
    const isCollapsed = collapsed[task.id] ?? false;
    const names = task.assigneeIds
      .map((personId) => people.find((person) => person.id === personId)?.name)
      .filter(Boolean)
      .join(", ");
    const canProgress = canUpdateProgress(task, hasChildren);
    const progressPct = Math.max(0, Math.min(100, task.progress ?? 0));
    const visual = classifyTaskVisual(task.name, theme === "dark");
    const progressTone = progressPct >= 100 ? colors.success : visual.accent;
    const statusLabel = taskProgressStatus(progressPct);

    return (
      <View key={task.id} style={[styles.taskStack, nested && styles.taskStackNested]}>
        <View
          style={[
            styles.taskCard,
            nested && styles.taskNested,
            {
              backgroundColor: visual.cardBg,
              borderColor: theme === "dark" ? colors.line : `${visual.accent}33`,
              borderLeftColor: visual.accent,
            },
          ]}
        >
          <View style={styles.taskHeader}>
            {hasChildren ? (
              <Pressable
                onPress={() =>
                  setCollapsed((prev) => ({ ...prev, [task.id]: !isCollapsed }))
                }
                style={[styles.collapseBtn, { backgroundColor: visual.iconBg }]}
                accessibilityLabel={isCollapsed ? "Expandir subtarefas" : "Recolher subtarefas"}
              >
                <Ionicons
                  name={isCollapsed ? "add" : "remove"}
                  size={16}
                  color={visual.accent}
                />
              </Pressable>
            ) : null}

            <View style={[styles.taskIcon, { backgroundColor: visual.iconBg }]}>
              <Ionicons name={visual.icon} size={18} color={visual.accent} />
            </View>

            <View style={styles.taskBody}>
              <View style={[styles.taskTag, { backgroundColor: visual.tagBg }]}>
                <Text style={[styles.taskTagText, { color: visual.accent }]}>
                  {visual.category}
                </Text>
              </View>

              <Text style={[styles.taskName, task.completed && styles.taskDone]} numberOfLines={3}>
                {task.name}
              </Text>

              <Text style={styles.taskMeta} numberOfLines={2}>
                {formatBr(task.startDate)}
                {" a "}
                {formatBr(task.endDate)}
                {names ? ` | ${names}` : ""}
              </Text>

              <View style={styles.progressLine}>
                <Text style={[styles.progressPct, { color: progressTone }]}>{progressPct}%</Text>
                <View style={[styles.progressTrack, { backgroundColor: theme === "dark" ? colors.line : "#FFFFFFAA" }]}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${progressPct}%`, backgroundColor: progressTone },
                    ]}
                  />
                </View>
                <Text style={[styles.progressStatus, { color: progressTone }]} numberOfLines={1}>
                  {statusLabel}
                </Text>
              </View>

              {canProgress ? (
                <View style={styles.progressRow}>
                  {TASK_PROGRESS.map((step) => (
                    <Pressable
                      key={step}
                      style={[
                        styles.progressChip,
                        task.progress === step && { backgroundColor: visual.accent, borderColor: visual.accent },
                      ]}
                      onPress={() => void setProgress(task, step)}
                    >
                      <Text
                        style={[
                          styles.progressChipText,
                          task.progress === step && styles.progressChipTextActive,
                        ]}
                      >
                        {step}%
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              <View style={styles.iconActions}>
                <IconAction
                  name="comment"
                  label="Comentarios"
                  onPress={() => openTaskComments(task)}
                />
                {canManage ? (
                  <>
                    <IconAction name="edit" label="Editar" onPress={() => startEditTask(task)} />
                    {!nested ? (
                      <IconAction
                        name="branch"
                        label="Subtarefa"
                        onPress={() => startCreateTask(task.phase, task.id)}
                      />
                    ) : null}
                    <IconAction
                      name="delete"
                      label="Excluir"
                      variant="danger"
                      onPress={() => confirmDeleteTask(task)}
                    />
                  </>
                ) : null}
              </View>
            </View>
          </View>
        </View>
        {!isCollapsed ? kids.map((child) => renderTaskCard(child, true)) : null}
      </View>
    );
  }

  const parentOptions = tasks
    .filter((task) => !task.parentId && (!editingTask||task.id !== editingTask.id))
    .map((task) => ({ value: task.id, label: task.name }));

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <Stack.Screen options={{ title: project?.name ?? "Projeto" }} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={loading||historyLoading}
            onRefresh={() => {
              void reload();
              if (tab === "comentarios") void loadHistory(commentTaskId);
            }}
          />
        }
      >
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}
        {loading && !project ? <ActivityIndicator color={colors.navy} /> : null}
        {!loading && !project ? <Text style={styles.empty}>Projeto nao encontrado.</Text> : null}

        {project ? (
          <View style={styles.headerCard}>
            <Text style={styles.title}>{project.name}</Text>
            <Text style={styles.meta}>
              {STATUS_LABEL[project.status] ?? project.status}
              {" | "}
              {formatBr(project.startDate)}
              {" a "}
              {formatBr(project.endDate)}
            </Text>
            {project.description ? <Text style={styles.desc}>{project.description}</Text> : null}
            {canManage ? (
              <View style={styles.shareBox}>
                <Text style={styles.shareTitle}>Link publico do cronograma</Text>
                {share ? (
                  <>
                    <Text style={styles.meta}>Login: {share.login}</Text>
                    <Text style={styles.meta}>Expira: {formatDateTimeBr(share.expiresAt)}</Text>
                    {sharePassword ? (
                      <Text style={styles.meta}>Senha gerada: {sharePassword}</Text>
                    ) : null}
                    <View style={styles.rowActions}>
                      <Pressable style={styles.secondary} onPress={() => void shareLink()}>
                        <Text style={styles.secondaryText}>Compartilhar</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.danger, shareBusy && styles.disabled]}
                        disabled={shareBusy}
                        onPress={() => void revokeShare()}
                      >
                        <Text style={styles.dangerText}>Revogar</Text>
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <Pressable
                    style={[styles.button, shareBusy && styles.disabled]}
                    disabled={shareBusy}
                    onPress={() => void createShare()}
                  >
                    {shareBusy ? (
                      <ActivityIndicator color={colors.white} />
                    ) : (
                      <Text style={styles.buttonText}>Gerar link</Text>
                    )}
                  </Pressable>
                )}
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.tabs}>
          {(
            [
              ["detalhes", "Detalhes"],
              ["cronograma", "Cronograma"],
              ["comentarios", "Comentarios"],
            ] as const
          ).map(([value, label]) => (
            <Pressable
              key={value}
              style={[styles.tab, tab === value && styles.tabActive]}
              onPress={() => {
                if (value === "comentarios") openProjectComments();
                else setTab(value);
              }}
            >
              <Text style={[styles.tabText, tab === value && styles.tabTextActive]}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {tab === "detalhes" && project ? (
          <>
            <View style={styles.infoGrid}>
              <View style={styles.infoCard}>
                <Text style={styles.infoLabel}>Cliente</Text>
                <Text style={styles.infoValue}>
                  {state?.clients.find((client) => client.id === project.clientId)?.name ??
                    "Nenhum cliente"}
                </Text>
              </View>
              <View style={styles.infoCard}>
                <Text style={styles.infoLabel}>Lider</Text>
                <Text style={styles.infoValue}>
                  {people.find((person) => person.id === project.leaderId)?.name ?? "Nenhum lider"}
                </Text>
              </View>
              <View style={styles.infoCard}>
                <Text style={styles.infoLabel}>Tarefas</Text>
                <Text style={styles.infoValue}>
                  {scheduleProgress(tasks)}% | {tasks.filter((task) => task.completed).length} de{" "}
                  {tasks.length} concluidas
                </Text>
              </View>
              <View style={styles.infoCard}>
                <Text style={styles.infoLabel}>Orcamento previsto</Text>
                <Text style={styles.infoValue}>{formatBRL(project.budget ?? 0)}</Text>
              </View>
              <View style={styles.infoCard}>
                <Text style={styles.infoLabel}>Equipe</Text>
                <Text style={styles.infoValue}>
                  {(project.teamIds ?? []).length} colaborador(es)
                </Text>
              </View>
              <View style={styles.infoCard}>
                <Text style={styles.infoLabel}>Observacoes</Text>
                <Text style={styles.infoValue}>{project.notes||"-"}</Text>
              </View>
            </View>

            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Valores por area</Text>
              {(
                [
                  ["automacao", "Automacao"],
                  ["mecanica", "Mecanica"],
                  ["hardware", "Hardware"],
                  ["software", "Software"],
                ] as const
              ).map(([key, label]) => (
                <Text key={key} style={styles.cardMeta}>
                  {label}: {formatBRL(project.budgetByArea?.[key] ?? 0)}
                </Text>
              ))}
            </View>

            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Equipe do projeto</Text>
              {people
                .filter((person) => (project.teamIds ?? []).includes(person.id))
                .map((person) => (
                  <View key={person.id} style={styles.teamRow}>
                    <Text style={styles.cardTitle}>{person.name}</Text>
                    <Text style={styles.cardMeta}>
                      {person.role ?? "-"}
                      {person.area ? ` | ${AREA_LABEL[person.area] ?? person.area}` : ""}
                    </Text>
                  </View>
                ))}
              {(project.teamIds ?? []).length === 0 ? (
                <Text style={styles.empty}>Nenhum colaborador selecionado.</Text>
              ) : null}
            </View>

            <Pressable style={styles.button} onPress={() => setTab("cronograma")}>
              <Text style={styles.buttonText}>Abrir cronograma</Text>
            </Pressable>
          </>
        ) : null}

        {tab === "cronograma" ? (
          <>
            <Pressable style={styles.buttonSecondary} onPress={openProjectComments}>
              <Text style={styles.buttonSecondaryText}>Comentarios do projeto</Text>
            </Pressable>
            {phaseGroups.length === 0 ? (
              <Text style={styles.empty}>Nenhuma atividade neste projeto.</Text>
            ) : (
              phaseGroups.map(({ phase, roots }) => (
                <View key={phase} style={styles.phaseBlock}>
                  <View style={styles.phaseHeader}>
                    <Text style={styles.phaseTitle}>{PHASE_LABEL[phase] ?? phase}</Text>
                    {canManage ? (
                      <Pressable onPress={() => startCreateTask(phase)}>
                        <Text style={styles.phaseAdd}>Nova</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {roots.length === 0 ? (
                    <Text style={styles.empty}>Nenhuma tarefa nesta fase.</Text>
                  ) : (
                    roots.map((task) => renderTaskCard(task))
                  )}
                </View>
              ))
            )}
          </>
        ) : null}

        {tab === "comentarios" ? (
          <>
            <View style={styles.commentScope}>
              <Text style={styles.panelTitle}>
                {commentTaskId
                  ? `Solicitacoes: ${tasks.find((task) => task.id === commentTaskId)?.name ?? "atividade"}`
                  : "Comentarios do projeto"}
              </Text>
              {commentTaskId ? (
                <Pressable onPress={openProjectComments}>
                  <Text style={styles.phaseAdd}>Ver gerais</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.composer}>
              <TextInput
                value={comment}
                onChangeText={setComment}
                placeholder="Escreva um comentario"
                placeholderTextColor={colors.muted}
                style={styles.input}
                multiline
              />
              {pendingFiles.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pendingRow}>
                  {pendingFiles.map((file) => (
                    <View key={file.pathname} style={styles.pendingThumb}>
                      {isImageAttachment(file.mimeType, file.fileName) ? (
                        <Image source={{ uri: file.url }} style={styles.pendingImage} />
                      ) : (
                        <Text style={styles.attach}>{file.fileName}</Text>
                      )}
                    </View>
                  ))}
                </ScrollView>
              ) : null}
              <View style={styles.rowActions}>
                <Pressable
                  style={[styles.buttonSecondary, sending && styles.disabled]}
                  disabled={sending}
                  onPress={() => void pickAndUpload(true)}
                >
                  <Text style={styles.buttonSecondaryText}>Camera</Text>
                </Pressable>
                <Pressable
                  style={[styles.buttonSecondary, sending && styles.disabled]}
                  disabled={sending}
                  onPress={() => void pickAndUpload(false)}
                >
                  <Text style={styles.buttonSecondaryText}>Galeria</Text>
                </Pressable>
              </View>
              <Pressable
                style={[styles.button, sending && styles.disabled]}
                disabled={sending||(!comment.trim() && !pendingFiles.length)}
                onPress={() => void sendComment()}
              >
                {sending ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.buttonText}>Enviar</Text>
                )}
              </Pressable>
            </View>

            {historyError ? <Text style={styles.error}>{historyError}</Text> : null}
            {historyLoading && history.length === 0 ? (
              <ActivityIndicator color={colors.navy} />
            ) : null}
            {!historyLoading && history.length === 0 ? (
              <Text style={styles.empty}>Nenhum comentario ainda.</Text>
            ) : null}

            {history.map((item) => {
              const canEdit = canManage||item.authorId === user?.id;
              const canDelete = canManage;
              return (
                <View key={item.id} style={styles.commentCard}>
                  <Text style={styles.commentAuthor}>{item.authorName}</Text>
                  <Text style={styles.commentMeta}>{formatDateTimeBr(item.createdAt)}</Text>
                  {item.content ? <Text style={styles.commentBody}>{item.content}</Text> : null}
                  {item.attachments?.length ? (
                    <View style={styles.thumbGrid}>
                      {item.attachments.map((file) => {
                        const image = isImageAttachment(file.mime, file.name);
                        return (
                          <Pressable
                            key={file.id}
                            style={styles.thumbCard}
                            onPress={() => {
                              setViewerUrl(file.url);
                              setViewerName(file.name);
                            }}
                          >
                            {image ? (
                              <Image source={{ uri: file.url }} style={styles.thumbImage} />
                            ) : (
                              <View style={styles.thumbFallback}>
                                <Text style={styles.attach}>{file.name}</Text>
                              </View>
                            )}
                            <Text style={styles.thumbName} numberOfLines={1}>
                              {file.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                  {canEdit||canDelete ? (
                    <View style={styles.rowActions}>
                      {canEdit ? (
                        <Pressable
                          style={styles.secondary}
                          onPress={() => {
                            setEditingComment(item);
                            setEditContent(item.content);
                          }}
                        >
                          <Text style={styles.secondaryText}>Editar</Text>
                        </Pressable>
                      ) : null}
                      {canDelete ? (
                        <Pressable style={styles.danger} onPress={() => confirmDeleteComment(item)}>
                          <Text style={styles.dangerText}>Excluir</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </>
        ) : null}
      </ScrollView>

      <Modal visible={Boolean(viewerUrl)} transparent animationType="fade" onRequestClose={() => setViewerUrl(null)}>
        <View style={styles.viewerBackdrop}>
          <Pressable style={styles.viewerClose} onPress={() => setViewerUrl(null)}>
            <Text style={styles.viewerCloseText}>Fechar</Text>
          </Pressable>
          {viewerUrl ? (
            <Image source={{ uri: viewerUrl }} style={styles.viewerImage} resizeMode="contain" />
          ) : null}
          <Text style={styles.viewerName}>{viewerName}</Text>
        </View>
      </Modal>

      <FormModal
        open={taskOpen}
        title={editingTask ? "Editar tarefa" : "Nova tarefa"}
        onClose={() => setTaskOpen(false)}
        onSubmit={() => void saveTask()}
        submitting={taskSaving}
      >
        <Field
          label="Nome"
          value={taskDraft.name}
          onChangeText={(name) => setTaskDraft((prev) => ({ ...prev, name }))}
        />
        <ChoiceRow
          label="Fase"
          value={taskDraft.phase}
          onChange={(phase) => setTaskDraft((prev) => ({ ...prev, phase }))}
          options={PHASES.map((phase) => ({ value: phase, label: PHASE_LABEL[phase] }))}
        />
        <ChoiceRow
          label="Tarefa pai"
          value={taskDraft.parentId||"__none__"}
          onChange={(parentId) =>
            setTaskDraft((prev) => ({
              ...prev,
              parentId: parentId === "__none__" ? "" : parentId,
            }))
          }
          options={[{ value: "__none__", label: "Sem pai" }, ...parentOptions]}
        />
        <Field
          label="Inicio (AAAA-MM-DD)"
          value={taskDraft.startDate}
          onChangeText={(startDate) => setTaskDraft((prev) => ({ ...prev, startDate }))}
        />
        <Field
          label="Fim (AAAA-MM-DD)"
          value={taskDraft.endDate}
          onChangeText={(endDate) => setTaskDraft((prev) => ({ ...prev, endDate }))}
        />
        <Field
          label="Duracao (dias)"
          value={taskDraft.durationDays}
          onChangeText={(durationDays) => setTaskDraft((prev) => ({ ...prev, durationDays }))}
          keyboardType="numeric"
        />
        <ChoiceRow
          label="Progresso"
          value={String(taskDraft.progress)}
          onChange={(value) => setTaskDraft((prev) => ({ ...prev, progress: Number(value) }))}
          options={TASK_PROGRESS.map((step) => ({ value: String(step), label: `${step}%` }))}
        />
        <View style={styles.teamBlock}>
          <Text style={styles.teamLabel}>Responsaveis</Text>
          <View style={styles.teamWrap}>
            {people.map((person) => {
              const active = taskDraft.assigneeIds.includes(person.id);
              return (
                <Pressable
                  key={person.id}
                  style={[styles.teamChip, active && styles.teamChipActive]}
                  onPress={() => toggleAssignee(person.id)}
                >
                  <Text style={[styles.teamChipText, active && styles.teamChipTextActive]}>
                    {person.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </FormModal>

      <FormModal
        open={Boolean(editingComment)}
        title="Editar comentario"
        onClose={() => setEditingComment(null)}
        onSubmit={() => void saveCommentEdit()}
        submitting={sending}
      >
        <Field label="Texto" value={editContent} onChangeText={setEditContent} multiline />
      </FormModal>
    </SafeAreaView>
  );
}

function makeStyles(colors: ThemeColors, theme: "light" | "dark") {
  return StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.page },
  content: { padding: 16, paddingBottom: 40, gap: 10 },
  headerCard: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 14,
    gap: 6,
  },
  title: { fontSize: 20, fontWeight: "700", color: colors.navy },
  meta: { fontSize: 12, color: colors.muted },
  desc: { fontSize: 14, color: colors.text, lineHeight: 20 },
  shareBox: {
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 10,
    gap: 4,
  },
  shareTitle: { fontSize: 13, fontWeight: "700", color: colors.navy },
  tabs: { flexDirection: "row", gap: 6 },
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
  tabText: { fontWeight: "700", color: colors.text, fontSize: 12 },
  tabTextActive: { color: colors.white },
  infoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  infoCard: {
    width: "48%",
    flexGrow: 1,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 12,
    gap: 4,
  },
  infoLabel: { fontSize: 11, color: colors.muted, fontWeight: "700" },
  infoValue: { fontSize: 14, color: colors.text, fontWeight: "700" },
  panel: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 14,
    gap: 6,
  },
  panelTitle: { fontSize: 14, fontWeight: "700", color: colors.navy },
  cardTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
  cardMeta: { fontSize: 12, color: colors.muted },
  teamRow: { paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.line, gap: 2 },
  commentScope: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  pendingRow: { marginTop: 4 },
  pendingThumb: {
    width: 72,
    height: 72,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    marginRight: 8,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.page,
    padding: 4,
  },
  pendingImage: { width: "100%", height: "100%" },
  thumbGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  thumbCard: {
    width: "47%",
    flexGrow: 1,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: "hidden",
    backgroundColor: colors.page,
  },
  thumbImage: { width: "100%", height: 160 },
  thumbFallback: {
    minHeight: 90,
    alignItems: "center",
    justifyContent: "center",
    padding: 10,
  },
  thumbName: { fontSize: 11, color: colors.muted, paddingHorizontal: 8, paddingVertical: 6 },
  viewerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.92)",
    justifyContent: "center",
    padding: 16,
  },
  viewerClose: {
    alignSelf: "flex-end",
    marginBottom: 12,
    backgroundColor: "rgba(255,255,255,0.15)",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  viewerCloseText: { color: colors.white, fontWeight: "700" },
  viewerImage: { width: "100%", height: "75%" },
  viewerName: { color: colors.white, textAlign: "center", marginTop: 10 },
  phaseBlock: {
    gap: 8,
  },
  phaseHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  phaseTitle: { fontSize: 14, fontWeight: "700", color: colors.navy },
  phaseAdd: { fontSize: 13, fontWeight: "700", color: colors.navy },
  taskStack: { gap: 8 },
  taskStackNested: { marginLeft: 12, paddingLeft: 4 },
  taskCard: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    borderLeftWidth: 4,
    borderLeftColor: colors.brand,
    backgroundColor: colors.card,
    padding: 14,
    gap: 10,
  },
  taskNested: {
    opacity: 0.98,
  },
  taskHeader: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  taskIcon: {
    width: 40,
    height: 40,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  taskBody: { flex: 1, gap: 6, minWidth: 0 },
  taskTag: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  taskTagText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  collapseBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: colors.secondaryBtn,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  taskName: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
    lineHeight: 20,
    textTransform: "uppercase",
  },
  taskDone: { textDecorationLine: "line-through", color: colors.muted },
  taskMeta: { fontSize: 12, color: colors.muted, lineHeight: 16 },
  progressLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
  },
  progressPct: { fontSize: 12, fontWeight: "800", minWidth: 36 },
  progressStatus: { fontSize: 10, fontWeight: "700", maxWidth: 118, textAlign: "right" },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: 999,
    backgroundColor: colors.surface2,
    overflow: "hidden",
  },
  progressFill: { height: "100%", borderRadius: 999 },
  progressRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  progressChip: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: colors.page,
  },
  progressChipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  progressChipText: { fontSize: 11, fontWeight: "700", color: colors.text },
  progressChipTextActive: { color: colors.white },
  composer: { gap: 8 },
  input: {
    minHeight: 110,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.card,
    color: colors.text,
    textAlignVertical: "top",
    fontSize: 15,
    lineHeight: 22,
  },
  rowActions: { flexDirection: "row", gap: 8, marginTop: 8 },
  iconActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
  },
  button: {
    backgroundColor: colors.brand,
    borderRadius: 10,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonSecondary: {
    flex: 1,
    backgroundColor: colors.secondaryBtn,
    borderRadius: 10,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: colors.white, fontWeight: "700" },
  buttonSecondaryText: { color: colors.navy, fontWeight: "700" },
  secondary: {
    flex: 1,
    minHeight: 36,
    borderRadius: 6,
    backgroundColor: colors.secondaryBtn,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 4,
  },
  secondaryText: { color: colors.navy, fontWeight: "700", fontSize: 11 },
  danger: {
    flex: 1,
    minHeight: 36,
    borderRadius: 6,
    backgroundColor: theme === "dark" ? "rgba(220,38,38,0.18)" : "#FEE2E2",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 4,
  },
  dangerText: { color: colors.danger, fontWeight: "700", fontSize: 11 },
  disabled: { opacity: 0.7 },
  commentCard: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 12,
    gap: 4,
  },
  commentAuthor: { fontSize: 13, fontWeight: "700", color: colors.text },
  commentMeta: { fontSize: 11, color: colors.muted },
  commentBody: { fontSize: 15, color: colors.text, lineHeight: 22 },
  attach: { fontSize: 12, color: colors.navy, marginTop: 4, textAlign: "center" },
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
  message: { color: colors.success, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
  empty: { color: colors.muted, fontSize: 14, marginTop: 8, padding: 12 },
});
}
