import { useMemo, useCallback, useEffect, useState } from "react";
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
import { t } from "../../src/i18n";
import { formatDateTimeBr } from "../../src/lib/dates";
import type { ThemeColors } from "../../src/theme";
import { useTheme } from "../../src/theme/ThemeContext";

const FIELD_OPTIONS = [
  { value: "", label: "Todos os campos" },
  { value: "prazo", label: "Prazo" },
  { value: "status", label: "Status" },
  { value: "orcamento", label: "Orcamento" },
  { value: "equipe", label: "Equipe" },
  { value: "tarefa", label: "Tarefa" },
  { value: "cadastro", label: "Cadastro" },
  { value: "caixa", label: "Caixa" },
  { value: "senha", label: "Senha" },
] as const;

const ENTITY_OPTIONS = [
  { value: "", label: "Todas as entidades" },
  { value: "project", label: "Projeto" },
  { value: "user", label: "Usuario" },
  { value: "caixa", label: "Caixa" },
] as const;

type AuditItem = {
  id: string;
  summary?: string;
  field?: string;
  entityLabel?: string;
  entityType?: string;
  actorName?: string;
  createdAt: string;
};

export default function HistoricoScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const [items, setItems] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [field, setField] = useState("");
  const [entityType, setEntityType] = useState("");

  const reload = useCallback(async () => {
    if (!user?.isManagement) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (field) params.set("field", field);
      if (entityType) params.set("entityType", entityType);
      const data = await apiRequest<{ items: AuditItem[] }>(`/api/audit?${params.toString()}`);
      setItems(data.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar historico");
    } finally {
      setLoading(false);
    }
  }, [user?.isManagement, field, entityType]);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (!user?.isManagement) {
    return (
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <View style={styles.content}>
          <Text style={styles.title}>{t.historico}</Text>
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
        <Text style={styles.title}>{t.historico}</Text>

        <Text style={styles.label}>Campo</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {FIELD_OPTIONS.map((option) => {
            const active = field === option.value;
            return (
              <Pressable
                key={option.value || "all-fields"}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setField(option.value)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={styles.label}>Entidade</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {ENTITY_OPTIONS.map((option) => {
            const active = entityType === option.value;
            return (
              <Pressable
                key={option.value || "all-entities"}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setEntityType(option.value)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading && items.length === 0 ? <ActivityIndicator color={colors.navy} /> : null}
        {!loading && items.length === 0 ? <Text style={styles.empty}>Nenhum evento.</Text> : null}
        {items.map((item) => (
          <View key={item.id} style={styles.card}>
            <Text style={styles.cardTitle}>
              {item.summary || item.entityLabel || item.field || "Evento"}
            </Text>
            <Text style={styles.meta}>
              {item.field ? `${item.field} | ` : ""}
              {item.entityType ? `${item.entityType} | ` : ""}
              {item.actorName ? `${item.actorName} | ` : ""}
              {formatDateTimeBr(item.createdAt)}
            </Text>
          </View>
        ))}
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
  label: { fontSize: 13, fontWeight: "700", color: colors.text, marginTop: 2 },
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
  cardTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
  meta: { fontSize: 12, color: colors.muted },
  error: { color: colors.danger, fontSize: 13 },
  empty: { color: colors.muted, fontSize: 14 },
});
}
