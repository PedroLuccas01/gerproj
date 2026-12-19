import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { apiDownload, apiRequest } from "../api/client";
import { parseBRL } from "../lib/money";
import { shareBytes } from "../lib/share-file";
import type { ThemeColors } from "../theme";
import { useTheme } from "../theme/ThemeContext";

type CashCategory = { id: string; name: string; flowType: "in" | "out"; active: boolean };
type CashPaymentMethod = { id: string; name: string; active: boolean };

export type CashSettingsState = {
  settings?: { companyName?: string; openingBalance?: number };
  categories?: CashCategory[];
  paymentMethods?: CashPaymentMethod[];
  transactions?: unknown[];
};

export function CashSettingsPanel({
  state,
  onRefresh,
  onMessage,
}: {
  state: CashSettingsState;
  onRefresh: () => Promise<void>;
  onMessage: (text: string, error?: boolean) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [companyName, setCompanyName] = useState(state.settings?.companyName ?? "");
  const [openingText, setOpeningText] = useState(
    (state.settings?.openingBalance ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 }),
  );
  const [categoryName, setCategoryName] = useState("");
  const [categoryType, setCategoryType] = useState<"in" | "out">("out");
  const [methodName, setMethodName] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetPassword, setResetPassword] = useState("");

  useEffect(() => {
    setCompanyName(state.settings?.companyName ?? "");
    setOpeningText((state.settings?.openingBalance ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 }));
  }, [state.settings?.companyName, state.settings?.openingBalance]);

  async function run(action: () => Promise<void>, ok: string) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      await onRefresh();
      onMessage(ok);
    } catch (err) {
      onMessage(err instanceof Error ? err.message : "Não foi possível concluir.", true);
    } finally {
      setBusy(false);
    }
  }

  function saveSettings() {
    void run(async () => {
      await apiRequest("/api/cash/settings", {
        method: "PATCH",
        body: { companyName: companyName.trim(), openingBalance: parseBRL(openingText) },
      });
    }, "Configurações salvas.");
  }

  function addCategory() {
    if (!categoryName.trim()) return;
    void run(async () => {
      await apiRequest("/api/cash/categories", {
        method: "POST",
        body: { name: categoryName.trim(), flowType: categoryType },
      });
      setCategoryName("");
    }, "Categoria criada.");
  }

  function addMethod() {
    if (!methodName.trim()) return;
    void run(async () => {
      await apiRequest("/api/cash/payment-methods", { method: "POST", body: { name: methodName.trim() } });
      setMethodName("");
    }, "Forma de pagamento criada.");
  }

  async function exportWorkbook() {
    if (busy) return;
    setBusy(true);
    try {
      const year = new Date().getFullYear();
      const file = await apiDownload(`/api/cash/export?year=${year}`);
      await shareBytes(
        file.bytes,
        file.filename,
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
    } catch (err) {
      onMessage(err instanceof Error ? err.message : "Não foi possível exportar.", true);
    } finally {
      setBusy(false);
    }
  }

  function confirmReset() {
    if (!resetPassword.trim()) {
      onMessage("Informe sua senha para zerar os registros.", true);
      return;
    }
    Alert.alert("Zerar registros do caixa", "Todos os lançamentos serão removidos. Continuar?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Zerar",
        style: "destructive",
        onPress: () => {
          void run(async () => {
            await apiRequest("/api/cash/reset", {
              method: "POST",
              body: { password: resetPassword, confirm: "ZERAR REGISTROS CAIXA" },
            });
            setResetPassword("");
            setResetOpen(false);
          }, "Registros do caixa zerados.");
        },
      },
    ]);
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <Text style={styles.title}>Empresa e saldo inicial</Text>
        <Text style={styles.label}>Empresa</Text>
        <TextInput
          value={companyName}
          onChangeText={setCompanyName}
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        <Text style={styles.label}>Saldo inicial</Text>
        <TextInput
          value={openingText}
          onChangeText={setOpeningText}
          keyboardType="decimal-pad"
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        <Pressable style={[styles.button, busy && styles.disabled]} disabled={busy} onPress={saveSettings}>
          <Text style={styles.buttonText}>Salvar configurações</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Categorias</Text>
        <TextInput
          value={categoryName}
          onChangeText={setCategoryName}
          placeholder="Nova categoria"
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        <View style={styles.row}>
          <Pressable
            style={[styles.chip, categoryType === "in" && styles.chipActive]}
            onPress={() => setCategoryType("in")}
          >
            <Text style={[styles.chipText, categoryType === "in" && styles.chipTextActive]}>Entrada</Text>
          </Pressable>
          <Pressable
            style={[styles.chip, categoryType === "out" && styles.chipActive]}
            onPress={() => setCategoryType("out")}
          >
            <Text style={[styles.chipText, categoryType === "out" && styles.chipTextActive]}>Saída</Text>
          </Pressable>
          <Pressable style={[styles.smallButton, busy && styles.disabled]} disabled={busy} onPress={addCategory}>
            <Text style={styles.smallButtonText}>Adicionar</Text>
          </Pressable>
        </View>
        {(state.categories ?? []).map((category) => (
          <View key={category.id} style={styles.item}>
            <Text style={[styles.itemText, !category.active && styles.inactive]}>
              {category.name} ({category.flowType === "in" ? "entrada" : "saída"})
            </Text>
            <Pressable
              disabled={busy}
              onPress={() =>
                void run(
                  () =>
                    apiRequest(`/api/cash/categories/${category.id}`, {
                      method: "PATCH",
                      body: { active: !category.active },
                    }).then(() => undefined),
                  category.active ? "Categoria desativada." : "Categoria ativada.",
                )
              }
            >
              <Text style={styles.link}>{category.active ? "Desativar" : "Ativar"}</Text>
            </Pressable>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Formas de pagamento</Text>
        <TextInput
          value={methodName}
          onChangeText={setMethodName}
          placeholder="Nova forma de pagamento"
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        <Pressable style={[styles.button, busy && styles.disabled]} disabled={busy} onPress={addMethod}>
          <Text style={styles.buttonText}>Adicionar</Text>
        </Pressable>
        {(state.paymentMethods ?? []).map((method) => (
          <View key={method.id} style={styles.item}>
            <Text style={[styles.itemText, !method.active && styles.inactive]}>{method.name}</Text>
            <Pressable
              disabled={busy}
              onPress={() =>
                void run(
                  () =>
                    apiRequest(`/api/cash/payment-methods/${method.id}`, {
                      method: "PATCH",
                      body: { active: !method.active },
                    }).then(() => undefined),
                  method.active ? "Forma desativada." : "Forma ativada.",
                )
              }
            >
              <Text style={styles.link}>{method.active ? "Desativar" : "Ativar"}</Text>
            </Pressable>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Planilha</Text>
        <Pressable style={[styles.button, busy && styles.disabled]} disabled={busy} onPress={() => void exportWorkbook()}>
          <Text style={styles.buttonText}>Exportar Excel do caixa</Text>
        </Pressable>
        <Pressable onPress={() => setResetOpen((open) => !open)}>
          <Text style={styles.danger}>Zerar registros do caixa</Text>
        </Pressable>
        {resetOpen ? (
          <>
            <TextInput
              value={resetPassword}
              onChangeText={setResetPassword}
              secureTextEntry
              placeholder="Senha da sua conta"
              placeholderTextColor={colors.muted}
              style={styles.input}
            />
            <Pressable style={[styles.dangerButton, busy && styles.disabled]} disabled={busy} onPress={confirmReset}>
              <Text style={styles.buttonText}>Confirmar</Text>
            </Pressable>
          </>
        ) : null}
      </View>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    wrap: { gap: 12 },
    card: {
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.card,
      padding: 14,
      gap: 8,
    },
    title: { fontSize: 15, fontWeight: "700", color: colors.navy },
    label: { fontSize: 12, fontWeight: "600", color: colors.muted },
    hint: { fontSize: 12, color: colors.muted },
    input: {
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: 6,
      paddingHorizontal: 10,
      paddingVertical: 8,
      color: colors.text,
      backgroundColor: colors.page,
    },
    button: {
      minHeight: 40,
      borderRadius: 6,
      backgroundColor: colors.brand,
      alignItems: "center",
      justifyContent: "center",
    },
    buttonText: { color: colors.white, fontWeight: "700" },
    disabled: { opacity: 0.5 },
    row: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
    chip: {
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: 6,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
    chipText: { fontSize: 13, fontWeight: "700", color: colors.text },
    chipTextActive: { color: colors.white },
    smallButton: {
      borderRadius: 6,
      backgroundColor: colors.brand,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    smallButtonText: { color: colors.white, fontWeight: "700", fontSize: 13 },
    item: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 8,
      paddingVertical: 6,
      borderTopWidth: 1,
      borderTopColor: colors.lineSubtle,
    },
    itemText: { flex: 1, fontSize: 13, color: colors.text },
    inactive: { color: colors.muted, textDecorationLine: "line-through" },
    link: { fontSize: 13, fontWeight: "700", color: colors.brand },
    danger: { fontSize: 13, fontWeight: "700", color: colors.danger, marginTop: 4 },
    dangerButton: {
      minHeight: 40,
      borderRadius: 6,
      backgroundColor: colors.danger,
      alignItems: "center",
      justifyContent: "center",
    },
  });
}
