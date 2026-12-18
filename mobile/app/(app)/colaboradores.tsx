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
import { AREA_LABEL, AREA_OPTIONS } from "../../src/constants";
import { useAppData } from "../../src/hooks/useAppData";
import { t } from "../../src/i18n";
import type { Collaborator } from "../../src/types";
import type { ThemeColors } from "../../src/theme";
import { useTheme } from "../../src/theme/ThemeContext";
import { ChoiceRow, Field, FormModal } from "../../src/ui/FormModal";
import { IconAction } from "../../src/ui/IconAction";

type AccountUser = {
  id: string;
  name: string;
  email: string;
  status: "pending" | "active" | "rejected";
  isAdmin: boolean;
};

type Draft = {
  name: string;
  email: string;
  role: string;
  area: string;
  phone: string;
  active: boolean;
  password: string;
};

const emptyDraft = (): Draft => ({
  name: "",
  email: "",
  role: "",
  area: "automacao",
  phone: "",
  active: true,
  password: "",
});

export default function ColaboradoresScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const { state, loading, error, reload } = useAppData(Boolean(user?.isManagement));
  const [query, setQuery] = useState("");
  const [accounts, setAccounts] = useState<AccountUser[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Collaborator | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [approveRole, setApproveRole] = useState<Record<string, string>>({});
  const [approveArea, setApproveArea] = useState<Record<string, string>>({});

  const loadUsers = useCallback(async () => {
    if (!user?.isManagement) return;
    try {
      const data = await apiRequest<{ users: AccountUser[] }>("/api/users");
      setAccounts(data.users ?? []);
    } catch {
      setAccounts([]);
    }
  }, [user?.isManagement]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (state?.collaborators ?? [])
      .filter((item) => !q||item.name.toLowerCase().includes(q)||(item.email ?? "").includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [state?.collaborators, query]);

  const pending = accounts.filter((item) => item.status === "pending");

  function startCreate() {
    setEditing(null);
    setDraft(emptyDraft());
    setOpen(true);
  }

  function startEdit(person: Collaborator) {
    setEditing(person);
    setDraft({
      name: person.name,
      email: person.email ?? "",
      role: person.role ?? "",
      area: person.area ?? "automacao",
      phone: person.phone ?? "",
      active: person.active !== false,
      password: "",
    });
    setOpen(true);
  }

  async function save() {
    if (!draft.name.trim()||!draft.role.trim()) {
      setMessage("Nome e cargo sao obrigatorios.");
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      if (editing) {
        await apiRequest(`/api/collaborators/${editing.id}`, {
          method: "PATCH",
          body: {
            name: draft.name.trim(),
            email: draft.email.trim().toLowerCase(),
            role: draft.role.trim(),
            area: draft.area,
            phone: draft.phone.trim(),
            active: draft.active,
            ...(draft.password.trim() ? { password: draft.password.trim() } : {}),
          },
        });
      } else {
        await apiRequest("/api/collaborators", {
          method: "POST",
          body: {
            name: draft.name.trim(),
            email: draft.email.trim().toLowerCase(),
            role: draft.role.trim(),
            area: draft.area,
            phone: draft.phone.trim(),
            active: draft.active,
          },
        });
      }
      setOpen(false);
      await reload();
      await loadUsers();
      setMessage(editing ? "Colaborador atualizado." : "Colaborador criado.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Falha ao salvar");
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(person: Collaborator) {
    Alert.alert("Excluir colaborador", `Excluir ${person.name}?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await apiRequest(`/api/collaborators/${person.id}`, { method: "DELETE" });
              await reload();
              setMessage("Colaborador excluido.");
            } catch (err) {
              setMessage(err instanceof Error ? err.message : "Falha ao excluir");
            }
          })();
        },
      },
    ]);
  }

  async function approve(userId: string) {
    const role = (approveRole[userId] ?? "").trim();
    const area = approveArea[userId] ?? "automacao";
    if (!role) {
      setMessage("Informe o cargo para aprovar.");
      return;
    }
    try {
      await apiRequest(`/api/users/${userId}/approve`, {
        method: "POST",
        body: { role, area },
      });
      await loadUsers();
      await reload();
      setMessage("Cadastro aprovado.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Falha ao aprovar");
    }
  }

  async function reject(userId: string) {
    try {
      await apiRequest(`/api/users/${userId}/reject`, { method: "POST" });
      await loadUsers();
      setMessage("Cadastro rejeitado.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Falha ao rejeitar");
    }
  }

  if (!user?.isManagement) {
    return (
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <View style={styles.content}>
          <Text style={styles.title}>Colaboradores</Text>
          <Text style={styles.subtitle}>{t.acessoGestao}</Text>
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
              void reload();
              void loadUsers();
            }}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Colaboradores</Text>
          </View>
          <IconAction name="add" label="Novo" variant="primary" onPress={startCreate} />
        </View>

        {message ? <Text style={styles.message}>{message}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {pending.length ? (
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>Aguardando aprovacao ({pending.length})</Text>
            {pending.map((account) => (
              <View key={account.id} style={styles.pendingCard}>
                <Text style={styles.cardTitle}>{account.name}</Text>
                <Text style={styles.cardMeta}>{account.email}</Text>
                <TextInput
                  value={approveRole[account.id] ?? ""}
                  onChangeText={(value) => setApproveRole((prev) => ({ ...prev, [account.id]: value }))}
                  placeholder="Cargo"
                  placeholderTextColor={colors.muted}
                  style={styles.input}
                />
                <ChoiceRow
                  label="Area"
                  value={approveArea[account.id] ?? "automacao"}
                  onChange={(value) => setApproveArea((prev) => ({ ...prev, [account.id]: value }))}
                  options={AREA_OPTIONS.map((area) => ({ value: area, label: AREA_LABEL[area] }))}
                />
                <View style={styles.iconActions}>
                  <IconAction
                    name="reject"
                    label="Rejeitar"
                    variant="danger"
                    onPress={() => void reject(account.id)}
                  />
                  <IconAction
                    name="adminOn"
                    label="Aprovar"
                    variant="primary"
                    onPress={() => void approve(account.id)}
                  />
                </View>
              </View>
            ))}
          </View>
        ) : null}

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar colaborador"
          placeholderTextColor={colors.muted}
          style={styles.search}
        />

        {loading && !state ? <ActivityIndicator color={colors.navy} /> : null}
        {items.map((item) => {
          const account = accounts.find(
            (userAccount) =>
              userAccount.email.toLowerCase() === (item.email ?? "").toLowerCase() &&
              userAccount.status === "active",
          );
          return (
            <View key={item.id} style={styles.card}>
              <Text style={styles.cardTitle}>
                {item.name}
                {account?.isAdmin ? " | Admin" : ""}
              </Text>
              {item.role ? <Text style={styles.cardMeta}>{item.role}</Text> : null}
              {item.area ? (
                <Text style={styles.cardMeta}>Area: {AREA_LABEL[item.area] ?? item.area}</Text>
              ) : null}
              {item.email ? <Text style={styles.cardMeta}>{item.email}</Text> : null}
              <Text style={styles.cardMeta}>
                {account?.isAdmin ? "Administrador" : item.area === "gestao" ? "Gestao" : "Colaborador"}
                {" | "}
                {item.active === false ? "Inativo" : "Ativo"}
              </Text>
              <View style={styles.iconActions}>
                {user?.isAdmin && account ? (
                  <IconAction
                    name={account.isAdmin ? "adminOff" : "adminOn"}
                    label={account.isAdmin ? "Remover admin" : "Tornar admin"}
                    variant={account.isAdmin ? "danger" : "secondary"}
                    onPress={() => {
                      const nextAdmin = !account.isAdmin;
                      Alert.alert(
                        nextAdmin ? "Tornar administrador" : "Remover administrador",
                        nextAdmin
                          ? `${item.name} tera acesso total, incluindo Caixa.`
                          : `${item.name} perdera o acesso de administrador.`,
                        [
                          { text: "Cancelar", style: "cancel" },
                          {
                            text: nextAdmin ? "Tornar admin" : "Remover admin",
                            style: nextAdmin ? "default" : "destructive",
                            onPress: () => {
                              void (async () => {
                                try {
                                  await apiRequest(`/api/users/${account.id}/admin`, {
                                    method: "POST",
                                    body: { isAdmin: nextAdmin },
                                  });
                                  await loadUsers();
                                  await reload();
                                  setMessage(
                                    nextAdmin ? "Administrador definido." : "Acesso admin removido.",
                                  );
                                } catch (err) {
                                  setMessage(err instanceof Error ? err.message : "Falha ao alterar admin");
                                }
                              })();
                            },
                          },
                        ],
                      );
                    }}
                  />
                ) : null}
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
      </ScrollView>

      <FormModal
        open={open}
        title={editing ? "Editar colaborador" : "Novo colaborador"}
        onClose={() => setOpen(false)}
        onSubmit={() => void save()}
        submitting={saving}
      >
        <Field label="Nome" value={draft.name} onChangeText={(name) => setDraft((prev) => ({ ...prev, name }))} />
        <Field
          label="E-mail"
          value={draft.email}
          onChangeText={(email) => setDraft((prev) => ({ ...prev, email }))}
          keyboardType="email-address"
        />
        <Field label="Cargo" value={draft.role} onChangeText={(role) => setDraft((prev) => ({ ...prev, role }))} />
        <ChoiceRow
          label="Area"
          value={draft.area}
          onChange={(area) => setDraft((prev) => ({ ...prev, area }))}
          options={AREA_OPTIONS.map((area) => ({ value: area, label: AREA_LABEL[area] }))}
        />
        <Field
          label="Telefone"
          value={draft.phone}
          onChangeText={(phone) => setDraft((prev) => ({ ...prev, phone }))}
          keyboardType="phone-pad"
        />
        <ChoiceRow
          label="Status"
          value={draft.active ? "1" : "0"}
          onChange={(value) => setDraft((prev) => ({ ...prev, active: value === "1" }))}
          options={[
            { value: "1", label: "Ativo" },
            { value: "0", label: "Inativo" },
          ]}
        />
        {editing ? (
          <Field
            label="Nova senha (opcional)"
            value={draft.password}
            onChangeText={(password) => setDraft((prev) => ({ ...prev, password }))}
            secureTextEntry
          />
        ) : null}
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
  panel: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: "#FEF2F2",
    padding: 12,
    gap: 10,
  },
  panelTitle: { fontSize: 14, fontWeight: "700", color: colors.danger },
  pendingCard: {
    borderRadius: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    gap: 8,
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
  cardMeta: { fontSize: 12, color: colors.muted },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.page,
    color: colors.text,
  },
  iconActions: { flexDirection: "row", gap: 6, marginTop: 8, justifyContent: "flex-end" },
  message: { color: colors.success, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
});
}
