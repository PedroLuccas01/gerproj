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
import { apiRequest } from "../../src/api/client";
import { useAuth } from "../../src/auth/AuthContext";
import { useAppData } from "../../src/hooks/useAppData";
import { t } from "../../src/i18n";
import type { Client } from "../../src/types";
import type { ThemeColors } from "../../src/theme";
import { useTheme } from "../../src/theme/ThemeContext";
import { Field, FormModal } from "../../src/ui/FormModal";
import { IconAction } from "../../src/ui/IconAction";

type Draft = {
  name: string;
  contact: string;
  email: string;
};

const emptyDraft = (): Draft => ({ name: "", contact: "", email: "" });

export default function ClientesScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const { state, loading, error, reload } = useAppData(Boolean(user?.isManagement));
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (state?.clients ?? [])
      .filter(
        (item) =>
          !q ||
          item.name.toLowerCase().includes(q) ||
          (item.contact ?? "").toLowerCase().includes(q) ||
          (item.email ?? "").toLowerCase().includes(q),
      )
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [state?.clients, query]);

  function startCreate() {
    setEditing(null);
    setDraft(emptyDraft());
    setOpen(true);
  }

  function startEdit(client: Client) {
    setEditing(client);
    setDraft({
      name: client.name,
      contact: client.contact ?? "",
      email: client.email ?? "",
    });
    setOpen(true);
  }

  async function save() {
    if (!draft.name.trim()) {
      setMessage("Nome do cliente e obrigatorio.");
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const body = {
        name: draft.name.trim(),
        contact: draft.contact.trim(),
        email: draft.email.trim().toLowerCase(),
      };
      if (editing) {
        await apiRequest(`/api/clients/${editing.id}`, { method: "PATCH", body });
      } else {
        await apiRequest("/api/clients", { method: "POST", body });
      }
      setOpen(false);
      await reload();
      setMessage(editing ? "Cliente atualizado." : "Cliente criado.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Falha ao salvar");
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(client: Client) {
    Alert.alert("Excluir cliente", `Excluir ${client.name}?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await apiRequest(`/api/clients/${client.id}`, { method: "DELETE" });
              await reload();
              setMessage("Cliente excluido.");
            } catch (err) {
              setMessage(err instanceof Error ? err.message : "Falha ao excluir");
            }
          })();
        },
      },
    ]);
  }

  if (!user?.isManagement) {
    return (
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <View style={styles.content}>
          <Text style={styles.title}>Clientes</Text>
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
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Clientes</Text>
          </View>
          <IconAction name="add" label="Novo" variant="primary" onPress={startCreate} />
        </View>

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar cliente"
          placeholderTextColor={colors.muted}
          style={styles.search}
        />
        {message ? <Text style={styles.message}>{message}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading && !state ? <ActivityIndicator color={colors.navy} /> : null}
        {!loading && items.length === 0 ? <Text style={styles.empty}>Nenhum cliente.</Text> : null}
        {items.map((item) => (
          <View key={item.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.cardTitle}>{item.name}</Text>
                {item.contact ? <Text style={styles.cardMeta}>{item.contact}</Text> : null}
                {item.email ? <Text style={styles.cardMeta}>{item.email}</Text> : null}
              </View>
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
          </View>
        ))}
      </ScrollView>

      <FormModal
        open={open}
        title={editing ? "Editar cliente" : "Novo cliente"}
        onClose={() => setOpen(false)}
        onSubmit={() => void save()}
        submitting={saving}
      >
        <Field label="Nome" value={draft.name} onChangeText={(name) => setDraft((prev) => ({ ...prev, name }))} />
        <Field
          label="Contato"
          value={draft.contact}
          onChangeText={(contact) => setDraft((prev) => ({ ...prev, contact }))}
        />
        <Field
          label="E-mail"
          value={draft.email}
          onChangeText={(email) => setDraft((prev) => ({ ...prev, email }))}
          keyboardType="email-address"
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
  card: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 14,
    gap: 4,
  },
  cardHeader: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  cardMeta: { fontSize: 12, color: colors.muted },
  iconActions: { flexDirection: "row", gap: 6 },
  empty: { color: colors.muted, fontSize: 14 },
  message: { color: colors.success, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
});
}
