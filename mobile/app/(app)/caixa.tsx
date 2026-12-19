import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError, apiDownload, apiRequest, setCashUnlockToken } from "../../src/api/client";
import { useAuth } from "../../src/auth/AuthContext";
import { t } from "../../src/i18n";
import { formatBr, todayIso } from "../../src/lib/dates";
import { formatBRL, parseBRL } from "../../src/lib/money";
import { shareBytes } from "../../src/lib/share-file";
import type { ThemeColors } from "../../src/theme";
import { radius } from "../../src/theme";
import { useTheme } from "../../src/theme/ThemeContext";
import { ChoiceRow, Field, FormModal } from "../../src/ui/FormModal";
import { CashSettingsPanel } from "../../src/ui/CashSettingsPanel";
import { IconAction } from "../../src/ui/IconAction";

const OUTFLOW = "#EA580C";
const OUTFLOW_MUTED = "#FB923C";
const MONTH_SHORT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

type Tab = "lancamentos" | "resumo" | "configuracoes";
type PeriodMode = "year" | "range";

type CashCategory = {
  id: string;
  name: string;
  flowType: "in" | "out";
  active: boolean;
};

type CashPaymentMethod = {
  id: string;
  name: string;
  active: boolean;
};

type CashTransaction = {
  id: string;
  date: string;
  description?: string;
  amount: number;
  flowType: "in" | "out" | string;
  categoryId: string;
  categoryName?: string;
  paymentMethodId: string;
  paymentMethodName?: string;
  documentRef?: string;
};

type CashState = {
  settings?: { companyName?: string; openingBalance?: number };
  totals?: {
    currentBalance?: number;
    totalIn?: number;
    totalOut?: number;
    openingBalance?: number;
    netResult?: number;
  };
  transactions?: CashTransaction[];
  categories?: CashCategory[];
  paymentMethods?: CashPaymentMethod[];
};

type MonthlySummary = {
  year: number;
  months: {
    month: number;
    label: string;
    totalIn: number;
    totalOut: number;
    monthNet: number;
    accumulatedBalance: number;
  }[];
};

type Draft = {
  date: string;
  description: string;
  categoryId: string;
  paymentMethodId: string;
  documentRef: string;
  amountText: string;
  flowType: "in" | "out";
};

function buildEmptyDraft(state: CashState | null): Draft {
  const defaultIn = state?.categories?.find((item) => item.active && item.flowType === "in");
  const method = state?.paymentMethods?.find((item) => item.active);
  return {
    date: todayIso(),
    description: "",
    categoryId: defaultIn?.id ?? "",
    paymentMethodId: method?.id ?? "",
    documentRef: "",
    amountText: "",
    flowType: "in",
  };
}

export default function CaixaScreen() {
  const { colors, theme } = useTheme();
  const styles = useMemo(() => makeStyles(colors, theme), [colors, theme]);
  const { user } = useAuth();
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("lancamentos");
  const [state, setState] = useState<CashState | null>(null);
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CashTransaction | null>(null);
  const [draft, setDraft] = useState<Draft>(buildEmptyDraft(null));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const now = useMemo(() => new Date(), []);
  const [year, setYear] = useState(now.getFullYear());
  const [periodMode, setPeriodMode] = useState<PeriodMode>("year");
  const [monthFrom, setMonthFrom] = useState(1);
  const [monthTo, setMonthTo] = useState(now.getMonth() + 1);
  const [periodOpen, setPeriodOpen] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "xlsx" | null>(null);
  const [draftYear, setDraftYear] = useState(now.getFullYear());
  const [draftMode, setDraftMode] = useState<PeriodMode>("year");
  const [draftFrom, setDraftFrom] = useState(1);
  const [draftTo, setDraftTo] = useState(now.getMonth() + 1);
  const outColor = theme === "dark" ? OUTFLOW_MUTED : OUTFLOW;
  const yearOptions = useMemo(() => {
    const current = now.getFullYear();
    return Array.from({ length: 8 }, (_, index) => current - 5 + index);
  }, [now]);

  const loadCash = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<CashState>("/api/cash");
      setState(data);
      setUnlocked(true);
    } catch (err) {
      if (err instanceof ApiError && (err.code === "CASH_LOCKED" || err.status === 403)) {
        setUnlocked(false);
        return;
      }
      setError(err instanceof Error ? err.message : "Erro ao carregar caixa");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSummary = useCallback(async () => {
    try {
      const data = await apiRequest<MonthlySummary>(`/api/cash/summary?year=${year}`);
      setSummary(data);
    } catch {
      /* resumo opcional */
    }
  }, [year]);

  const bootstrap = useCallback(async () => {
    if (!user?.isAdmin) {
      setUnlocked(false);
      return;
    }
    try {
      const status = await apiRequest<{ unlocked?: boolean }>("/api/cash/unlock");
      if (status.unlocked) {
        setUnlocked(true);
        await loadCash();
        await loadSummary();
      } else {
        setUnlocked(false);
      }
    } catch {
      setUnlocked(false);
    }
  }, [user?.isAdmin, loadCash, loadSummary]);

  useEffect(() => {
    void bootstrap();
    return () => {
      void setCashUnlockToken(null);
      void apiRequest("/api/cash/unlock", { method: "DELETE" }).catch(() => undefined);
    };
  }, [bootstrap]);

  async function unlock() {
    if (!password.trim() || unlocking) return;
    setUnlocking(true);
    setUnlockError(null);
    try {
      const data = await apiRequest<{ unlocked?: boolean; unlockToken?: string }>("/api/cash/unlock", {
        method: "POST",
        body: { password },
      });
      if (data.unlockToken) await setCashUnlockToken(data.unlockToken);
      setPassword("");
      setUnlocked(true);
      await loadCash();
      await loadSummary();
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : "Senha incorreta");
    } finally {
      setUnlocking(false);
    }
  }

  const months = useMemo(() => {
    const all = summary?.months ?? [];
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    let from = 1;
    let to = 12;
    if (periodMode === "year") {
      from = 1;
      to = year === currentYear ? currentMonth : 12;
    } else {
      from = Math.min(monthFrom, monthTo);
      to = Math.max(monthFrom, monthTo);
      if (year === currentYear) to = Math.min(to, currentMonth);
    }
    return all.filter((month) => month.month >= from && month.month <= to);
  }, [summary?.months, periodMode, monthFrom, monthTo, year, now]);

  const monthBarMax = useMemo(() => {
    const peak = Math.max(0, ...months.flatMap((month) => [month.totalIn, month.totalOut]));
    return Math.max(peak, 1);
  }, [months]);

  const selectedMonthTxs = useMemo(() => {
    if (!selectedMonth) return [];
    const prefix = `${year}-${String(selectedMonth).padStart(2, "0")}`;
    return (state?.transactions ?? [])
      .filter((tx) => tx.date.slice(0, 7) === prefix)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [selectedMonth, year, state?.transactions]);

  function openPeriodPicker() {
    setDraftYear(year);
    setDraftMode(periodMode);
    setDraftFrom(monthFrom);
    setDraftTo(monthTo);
    setPeriodOpen(true);
  }

  function applyPeriod() {
    const from = Math.min(draftFrom, draftTo);
    const to = Math.max(draftFrom, draftTo);
    setYear(draftYear);
    setPeriodMode(draftMode);
    setMonthFrom(from);
    setMonthTo(to);
    setSelectedMonth(null);
    setPeriodOpen(false);
    setTab("resumo");
  }

  useEffect(() => {
    if (unlocked) void loadSummary();
  }, [year, unlocked, loadSummary]);

  async function exportSummary(format: "pdf" | "xlsx") {
    if (exporting) return;
    setExporting(format);
    setMessage(null);
    try {
      let from = 1;
      let to = 12;
      if (periodMode === "year") {
        to = year === now.getFullYear() ? now.getMonth() + 1 : 12;
      } else {
        from = Math.min(monthFrom, monthTo);
        to = Math.max(monthFrom, monthTo);
        if (year === now.getFullYear()) to = Math.min(to, now.getMonth() + 1);
      }
      const file = await apiDownload(
        `/api/cash/summary/export?year=${year}&from=${from}&to=${to}&format=${format}`,
      );
      await shareBytes(
        file.bytes,
        file.filename,
        format === "pdf"
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível exportar o resumo.");
    } finally {
      setExporting(null);
    }
  }

  const txs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (state?.transactions ?? []).filter((tx) => {
      if (!q) return true;
      return (
        (tx.description ?? "").toLowerCase().includes(q) ||
        (tx.categoryName ?? "").toLowerCase().includes(q) ||
        (tx.documentRef ?? "").toLowerCase().includes(q)
      );
    });
  }, [state?.transactions, query]);

  const categoriesForFlow = useMemo(
    () =>
      (state?.categories ?? []).filter((item) => item.active && item.flowType === draft.flowType),
    [state?.categories, draft.flowType],
  );

  const paymentMethods = useMemo(
    () => (state?.paymentMethods ?? []).filter((item) => item.active),
    [state?.paymentMethods],
  );

  function startCreate() {
    setEditing(null);
    setDraft(buildEmptyDraft(state));
    setOpen(true);
  }

  function startEdit(tx: CashTransaction) {
    setEditing(tx);
    setDraft({
      date: tx.date.slice(0, 10),
      description: tx.description ?? "",
      categoryId: tx.categoryId,
      paymentMethodId: tx.paymentMethodId,
      documentRef: tx.documentRef ?? "",
      amountText: String(tx.amount).replace(".", ","),
      flowType: tx.flowType === "out" ? "out" : "in",
    });
    setOpen(true);
  }

  async function save() {
    const amount = parseBRL(draft.amountText);
    if (amount <= 0) {
      setMessage("Informe um valor maior que zero.");
      return;
    }
    if (!draft.categoryId || !draft.paymentMethodId) {
      setMessage("Selecione categoria e forma de pagamento.");
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const body = {
        date: draft.date.slice(0, 10),
        description: draft.description.trim(),
        categoryId: draft.categoryId,
        paymentMethodId: draft.paymentMethodId,
        documentRef: draft.documentRef.trim(),
        amount,
        flowType: draft.flowType,
      };
      if (editing) {
        await apiRequest(`/api/cash/transactions/${editing.id}`, { method: "PATCH", body });
      } else {
        await apiRequest("/api/cash/transactions", { method: "POST", body });
      }
      setOpen(false);
      await loadCash();
      await loadSummary();
      setMessage(editing ? "Lancamento atualizado." : "Lancamento criado.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Falha ao salvar");
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(tx: CashTransaction) {
    Alert.alert("Excluir lancamento", "Remover este lancamento?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: () => {
          void (async () => {
            try {
              await apiRequest(`/api/cash/transactions/${tx.id}`, { method: "DELETE" });
              await loadCash();
              await loadSummary();
              setMessage("Lancamento excluido.");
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
          <Text style={styles.title}>Caixa</Text>
          <Text style={styles.subtitle}>{t.acessoAdmin}</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (unlocked === false) {
    return (
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <View style={styles.unlockWrap}>
          <View style={styles.unlockCard}>
            <Text style={styles.unlockTitle}>Controle de caixa</Text>
            <Text style={styles.unlockText}>
              Ola, {user.name}. Digite sua senha de login para acessar esta area.
            </Text>
            <TextInput
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              placeholder="Senha da sua conta"
              placeholderTextColor={colors.muted}
              style={styles.input}
              onSubmitEditing={() => void unlock()}
            />
            {unlockError ? <Text style={styles.error}>{unlockError}</Text> : null}
            <Pressable
              style={[styles.button, (!password.trim() || unlocking) && styles.disabled]}
              disabled={!password.trim() || unlocking}
              onPress={() => void unlock()}
            >
              {unlocking ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.buttonText}>Acessar caixa</Text>
              )}
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (unlocked === null || (loading && !state)) {
    return (
      <SafeAreaView style={styles.safe} edges={["bottom"]}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.navy} />
          <Text style={styles.subtitle}>Carregando controle de caixa...</Text>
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
              void loadCash();
              void loadSummary();
            }}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Caixa</Text>
          </View>
          <IconAction name="add" label="Novo" variant="primary" onPress={startCreate} />
        </View>

        {message ? <Text style={styles.message}>{message}</Text> : null}

        <View style={styles.kpiGrid}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Saldo atual</Text>
            <Text style={styles.kpiValue}>{formatBRL(state?.totals?.currentBalance)}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Entradas</Text>
            <Text style={[styles.kpiValue, { color: colors.success }]}>
              {formatBRL(state?.totals?.totalIn)}
            </Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Saidas</Text>
            <Text style={[styles.kpiValue, { color: outColor }]}>
              {formatBRL(state?.totals?.totalOut)}
            </Text>
          </View>
        </View>

        <View style={styles.tabs}>
          <Pressable
            style={[styles.tab, tab === "lancamentos" && styles.tabActive]}
            onPress={() => setTab("lancamentos")}
          >
            <Text style={[styles.tabText, tab === "lancamentos" && styles.tabTextActive]}>
              Lancamentos
            </Text>
          </Pressable>
          <Pressable
            style={[styles.tab, tab === "resumo" && styles.tabActive]}
            onPress={() => {
              setTab("resumo");
              openPeriodPicker();
            }}
          >
            <View style={styles.tabInner}>
              <Ionicons
                name="calendar-outline"
                size={14}
                color={tab === "resumo" ? colors.white : colors.text}
              />
              <Text style={[styles.tabText, tab === "resumo" && styles.tabTextActive]}>
                Resumo {year}
              </Text>
            </View>
          </Pressable>
          <Pressable
            style={[styles.tab, tab === "configuracoes" && styles.tabActive]}
            onPress={() => setTab("configuracoes")}
          >
            <Text style={[styles.tabText, tab === "configuracoes" && styles.tabTextActive]}>
              Configurações
            </Text>
          </Pressable>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        {tab === "configuracoes" && state ? (
          <CashSettingsPanel
            state={state}
            onRefresh={async () => {
              await loadCash();
              await loadSummary();
            }}
            onMessage={(text, error) => {
              setMessage(error ? null : text);
              setError(error ? text : null);
            }}
          />
        ) : tab === "lancamentos" ? (
          <>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar lancamento"
              placeholderTextColor={colors.muted}
              style={styles.search}
            />
            {!txs.length ? <Text style={styles.empty}>Sem lancamentos.</Text> : null}
            {txs.slice(0, 80).map((tx) => {
              const inflow = tx.flowType === "in" || tx.flowType === "entrada";
              return (
                <View key={tx.id} style={styles.card}>
                  <View style={styles.row}>
                    <Text style={styles.cardTitle} numberOfLines={2}>
                      {tx.description || tx.categoryName || "Lancamento"}
                    </Text>
                    <Text style={[styles.amount, { color: inflow ? colors.success : outColor }]}>
                      {inflow ? "+" : "-"}
                      {formatBRL(Math.abs(tx.amount))}
                    </Text>
                  </View>
                  <Text style={styles.meta}>
                    {formatBr(tx.date)}
                    {tx.categoryName ? ` | ${tx.categoryName}` : ""}
                    {tx.paymentMethodName ? ` | ${tx.paymentMethodName}` : ""}
                  </Text>
                  <View style={styles.iconActions}>
                    <IconAction name="edit" label="Editar" onPress={() => startEdit(tx)} />
                    <IconAction
                      name="delete"
                      label="Excluir"
                      variant="danger"
                      onPress={() => confirmDelete(tx)}
                    />
                  </View>
                </View>
              );
            })}
          </>
        ) : (
          <View style={styles.resumoWrap}>
            <View style={styles.exportRow}>
              <Pressable
                style={[styles.exportBtn, exporting !== null && styles.disabled]}
                disabled={exporting !== null}
                onPress={() => void exportSummary("pdf")}
              >
                <Text style={styles.exportText}>{exporting === "pdf" ? "Exportando..." : "PDF"}</Text>
              </Pressable>
              <Pressable
                style={[styles.exportBtn, exporting !== null && styles.disabled]}
                disabled={exporting !== null}
                onPress={() => void exportSummary("xlsx")}
              >
                <Text style={styles.exportText}>{exporting === "xlsx" ? "Exportando..." : "Excel"}</Text>
              </Pressable>
            </View>
            <Pressable style={styles.periodChip} onPress={openPeriodPicker}>
              <Ionicons name="calendar-outline" size={14} color={colors.brand} />
              <Text style={styles.periodChipText}>
                {periodMode === "year"
                  ? `Ano ${year} · Jan–${MONTH_SHORT[Math.min(11, (year === now.getFullYear() ? now.getMonth() : 11))]}`
                  : `${MONTH_SHORT[Math.min(monthFrom, monthTo) - 1]}–${MONTH_SHORT[Math.max(monthFrom, monthTo) - 1]} ${year}`}
              </Text>
              <Text style={styles.periodChipChange}>Alterar</Text>
            </Pressable>

            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
                <Text style={styles.legendText}>Entradas</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: outColor }]} />
                <Text style={styles.legendText}>Saidas</Text>
              </View>
            </View>

            {!months.length ? (
              <Text style={styles.empty}>Sem dados de resumo para o periodo selecionado.</Text>
            ) : (
              months.map((month) => {
                const active = selectedMonth === month.month;
                const inWidth = Math.max(4, Math.round((month.totalIn / monthBarMax) * 100));
                const outWidth = Math.max(4, Math.round((month.totalOut / monthBarMax) * 100));
                const empty = month.totalIn <= 0 && month.totalOut <= 0;

                return (
                  <View
                    key={month.month}
                    style={[styles.monthCard, active && styles.monthCardActive]}
                  >
                    <Pressable
                      style={styles.monthMain}
                      onPress={() =>
                        setSelectedMonth((prev) => (prev === month.month ? null : month.month))
                      }
                    >
                      <Text style={styles.monthLabel}>{month.label.slice(0, 3)}</Text>

                      <View style={styles.monthBars}>
                        <View style={styles.monthBarTrack}>
                          <View
                            style={[
                              styles.monthBarFill,
                              {
                                width: empty ? "12%" : `${inWidth}%`,
                                backgroundColor: empty ? colors.line : colors.success,
                                opacity: empty ? 0.55 : 1,
                              },
                            ]}
                          />
                        </View>
                        <View style={styles.monthBarTrack}>
                          <View
                            style={[
                              styles.monthBarFill,
                              {
                                width: empty ? "12%" : `${outWidth}%`,
                                backgroundColor: empty ? colors.line : outColor,
                                opacity: empty ? 0.55 : 1,
                              },
                            ]}
                          />
                        </View>
                      </View>

                      <View style={styles.monthValues}>
                        <Text style={[styles.monthValueIn, empty && styles.monthValueMuted]}>
                          {formatBRL(month.totalIn)}
                        </Text>
                        <Text style={[styles.monthValueOut, { color: empty ? colors.muted : outColor }]}>
                          {formatBRL(month.totalOut)}
                        </Text>
                      </View>

                      <Ionicons
                        name={active ? "chevron-down" : "chevron-forward"}
                        size={16}
                        color={active ? colors.brand : colors.muted}
                      />
                    </Pressable>

                    {active ? (
                      <View style={styles.monthDetail}>
                        <View style={styles.monthDetailRow}>
                          <Text style={styles.meta}>Saldo do mes</Text>
                          <Text
                            style={[
                              styles.monthDetailValue,
                              {
                                color:
                                  month.monthNet >= 0 ? colors.success : colors.danger,
                              },
                            ]}
                          >
                            {formatBRL(month.monthNet)}
                          </Text>
                        </View>
                        <View style={styles.monthDetailRow}>
                          <Text style={styles.meta}>Saldo acumulado</Text>
                          <Text style={styles.monthDetailValue}>
                            {formatBRL(month.accumulatedBalance)}
                          </Text>
                        </View>

                        <Text style={styles.monthTxTitle}>
                          Lancamentos ({selectedMonthTxs.length})
                        </Text>
                        {!selectedMonthTxs.length ? (
                          <Text style={styles.empty}>Nenhum lancamento neste mes.</Text>
                        ) : (
                          selectedMonthTxs.map((tx) => {
                            const inflow = tx.flowType === "in" || tx.flowType === "entrada";
                            return (
                              <View key={tx.id} style={styles.monthTxCard}>
                                <View style={styles.row}>
                                  <Text style={styles.cardTitle} numberOfLines={2}>
                                    {tx.description || tx.categoryName || "Lancamento"}
                                  </Text>
                                  <Text
                                    style={[
                                      styles.amount,
                                      { color: inflow ? colors.success : outColor },
                                    ]}
                                  >
                                    {inflow ? "+" : "-"}
                                    {formatBRL(Math.abs(tx.amount))}
                                  </Text>
                                </View>
                                <Text style={styles.meta}>
                                  {formatBr(tx.date)}
                                  {tx.categoryName ? ` | ${tx.categoryName}` : ""}
                                  {tx.paymentMethodName ? ` | ${tx.paymentMethodName}` : ""}
                                </Text>
                                <View style={styles.iconActions}>
                                  <IconAction name="edit" label="Editar" onPress={() => startEdit(tx)} />
                                  <IconAction
                                    name="delete"
                                    label="Excluir"
                                    variant="danger"
                                    onPress={() => confirmDelete(tx)}
                                  />
                                </View>
                              </View>
                            );
                          })
                        )}
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={periodOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPeriodOpen(false)}
      >
        <View style={styles.periodBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPeriodOpen(false)} />
          <View style={styles.periodSheet}>
            <Text style={styles.periodTitle}>Selecionar periodo</Text>
            <Text style={styles.periodHint}>
              Escolha o ano inteiro ou um intervalo de meses. No ano atual, o fim e ate o mes de hoje.
            </Text>

            <View style={styles.modeRow}>
              <Pressable
                style={[styles.modeBtn, draftMode === "year" && styles.modeBtnActive]}
                onPress={() => setDraftMode("year")}
              >
                <Text style={[styles.modeText, draftMode === "year" && styles.modeTextActive]}>
                  Ano inteiro
                </Text>
              </Pressable>
              <Pressable
                style={[styles.modeBtn, draftMode === "range" && styles.modeBtnActive]}
                onPress={() => setDraftMode("range")}
              >
                <Text style={[styles.modeText, draftMode === "range" && styles.modeTextActive]}>
                  Periodo
                </Text>
              </Pressable>
            </View>

            <Text style={styles.periodSection}>Ano</Text>
            <View style={styles.yearGrid}>
              {yearOptions.map((option) => {
                const active = draftYear === option;
                return (
                  <Pressable
                    key={option}
                    style={[styles.yearChip, active && styles.yearChipActive]}
                    onPress={() => setDraftYear(option)}
                  >
                    <Text style={[styles.yearChipText, active && styles.yearChipTextActive]}>
                      {option}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {draftMode === "range" ? (
              <>
                <Text style={styles.periodSection}>De</Text>
                <View style={styles.monthGrid}>
                  {MONTH_SHORT.map((label, index) => {
                    const value = index + 1;
                    const active = draftFrom === value;
                    return (
                      <Pressable
                        key={`from-${label}`}
                        style={[styles.monthChip, active && styles.monthChipActive]}
                        onPress={() => setDraftFrom(value)}
                      >
                        <Text style={[styles.monthChipText, active && styles.monthChipTextActive]}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.periodSection}>Ate</Text>
                <View style={styles.monthGrid}>
                  {MONTH_SHORT.map((label, index) => {
                    const value = index + 1;
                    const active = draftTo === value;
                    return (
                      <Pressable
                        key={`to-${label}`}
                        style={[styles.monthChip, active && styles.monthChipActive]}
                        onPress={() => setDraftTo(value)}
                      >
                        <Text style={[styles.monthChipText, active && styles.monthChipTextActive]}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}

            <View style={styles.periodActions}>
              <Pressable style={styles.secondary} onPress={() => setPeriodOpen(false)}>
                <Text style={styles.secondaryText}>Cancelar</Text>
              </Pressable>
              <Pressable style={styles.periodApply} onPress={applyPeriod}>
                <Text style={styles.addText}>Aplicar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <FormModal
        open={open}
        title={editing ? "Editar lancamento" : "Novo lancamento"}
        onClose={() => setOpen(false)}
        onSubmit={() => void save()}
        submitting={saving}
      >
        <ChoiceRow
          label="Tipo"
          value={draft.flowType}
          onChange={(flowType) => {
            const next = flowType as "in" | "out";
            const first = (state?.categories ?? []).find(
              (item) => item.active && item.flowType === next,
            );
            setDraft((prev) => ({
              ...prev,
              flowType: next,
              categoryId: first?.id ?? "",
            }));
          }}
          options={[
            { value: "in", label: "Entrada" },
            { value: "out", label: "Saida" },
          ]}
        />
        <Field
          label="Data (AAAA-MM-DD)"
          value={draft.date}
          onChangeText={(date) => setDraft((prev) => ({ ...prev, date }))}
        />
        <Field
          label="Descricao"
          value={draft.description}
          onChangeText={(description) => setDraft((prev) => ({ ...prev, description }))}
        />
        <Field
          label="Valor"
          value={draft.amountText}
          onChangeText={(amountText) => setDraft((prev) => ({ ...prev, amountText }))}
          keyboardType="numeric"
        />
        <ChoiceRow
          label="Categoria"
          value={draft.categoryId}
          onChange={(categoryId) => setDraft((prev) => ({ ...prev, categoryId }))}
          options={categoriesForFlow.map((item) => ({ value: item.id, label: item.name }))}
        />
        <ChoiceRow
          label="Forma de pagamento"
          value={draft.paymentMethodId}
          onChange={(paymentMethodId) => setDraft((prev) => ({ ...prev, paymentMethodId }))}
          options={paymentMethods.map((item) => ({ value: item.id, label: item.name }))}
        />
        <Field
          label="Documento / referencia"
          value={draft.documentRef}
          onChangeText={(documentRef) => setDraft((prev) => ({ ...prev, documentRef }))}
        />
      </FormModal>
    </SafeAreaView>
  );
}

function makeStyles(colors: ThemeColors, theme: "light" | "dark") {
  return StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.page },
  content: { padding: 16, paddingBottom: 40, gap: 10 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontSize: 24, fontWeight: "700", color: colors.navy },
  subtitle: { fontSize: 14, color: colors.muted },
  addBtn: {
    backgroundColor: colors.brand,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  addText: { color: colors.white, fontWeight: "700" },
  unlockWrap: { flex: 1, justifyContent: "center", padding: 20 },
  unlockCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 20,
    gap: 10,
  },
  unlockTitle: { fontSize: 24, fontWeight: "700", color: colors.navy, textAlign: "center" },
  unlockText: { fontSize: 14, color: colors.muted, textAlign: "center", lineHeight: 20 },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.page,
    color: colors.text,
    marginTop: 8,
  },
  search: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.card,
    color: colors.text,
  },
  button: {
    marginTop: 4,
    backgroundColor: colors.brand,
    borderRadius: radius.md,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: colors.white, fontWeight: "700" },
  disabled: { opacity: 0.7 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  kpiCard: {
    flexGrow: 1,
    minWidth: "30%",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 12,
    gap: 4,
  },
  kpiLabel: { fontSize: 11, fontWeight: "600", color: colors.muted },
  kpiValue: { fontSize: 16, fontWeight: "700", color: colors.navy },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tab: {
    flexGrow: 1,
    flexBasis: "30%",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  exportRow: { flexDirection: "row", gap: 8 },
  exportBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  exportText: { fontWeight: "700", color: colors.navy },
  tabInner: { flexDirection: "row", alignItems: "center", gap: 6 },
  tabActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  tabText: { fontWeight: "700", color: colors.text },
  tabTextActive: { color: colors.white },
  periodChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  periodChipText: { flex: 1, fontSize: 13, fontWeight: "600", color: colors.text },
  periodChipChange: { fontSize: 12, fontWeight: "700", color: colors.brand },
  periodBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.55)",
    justifyContent: "flex-end",
  },
  periodSheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: 16,
    paddingBottom: 24,
    gap: 10,
    maxHeight: "88%",
  },
  periodTitle: { fontSize: 18, fontWeight: "700", color: colors.navy },
  periodHint: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  periodSection: { fontSize: 12, fontWeight: "700", color: colors.muted, marginTop: 4 },
  modeRow: { flexDirection: "row", gap: 8 },
  modeBtn: {
    flex: 1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.page,
    paddingVertical: 10,
    alignItems: "center",
  },
  modeBtnActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  modeText: { fontSize: 13, fontWeight: "700", color: colors.text },
  modeTextActive: { color: colors.white },
  yearGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  yearChip: {
    minWidth: 72,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.page,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: "center",
  },
  yearChipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  yearChipText: { fontSize: 14, fontWeight: "700", color: colors.text },
  yearChipTextActive: { color: colors.white },
  monthGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  monthChip: {
    width: "22%",
    flexGrow: 1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.page,
    paddingVertical: 10,
    alignItems: "center",
  },
  monthChipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  monthChipText: { fontSize: 12, fontWeight: "700", color: colors.text },
  monthChipTextActive: { color: colors.white },
  periodActions: { flexDirection: "row", gap: 8, marginTop: 8 },
  periodApply: {
    flex: 1,
    minHeight: 42,
    borderRadius: radius.md,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 14,
    gap: 6,
  },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  cardTitle: { flex: 1, fontSize: 14, fontWeight: "700", color: colors.text },
  amount: { fontSize: 13, fontWeight: "700" },
  meta: { fontSize: 12, color: colors.muted },
  resumoWrap: { gap: 8 },
  legendRow: { flexDirection: "row", gap: 14, paddingHorizontal: 2, paddingVertical: 2 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 999 },
  legendText: { fontSize: 12, fontWeight: "600", color: colors.muted },
  monthCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 10,
  },
  monthCardActive: {
    borderColor: colors.brand,
    backgroundColor: theme === "dark" ? "rgba(59,130,246,0.08)" : "#F8FBFF",
  },
  monthMain: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  monthLabel: {
    width: 34,
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
  },
  monthBars: { flex: 1, gap: 6, minWidth: 0 },
  monthBarTrack: {
    height: 7,
    borderRadius: 999,
    backgroundColor: colors.surface2,
    overflow: "hidden",
  },
  monthBarFill: {
    height: "100%",
    borderRadius: 999,
  },
  monthValues: {
    width: 92,
    alignItems: "flex-end",
    gap: 4,
  },
  monthValueIn: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.text,
  },
  monthValueOut: {
    fontSize: 11,
    fontWeight: "600",
  },
  monthValueMuted: { color: colors.muted },
  monthDetail: {
    borderTopWidth: 1,
    borderTopColor: colors.lineSubtle,
    paddingTop: 10,
    gap: 6,
  },
  monthDetailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  monthDetailValue: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
  },
  monthTxTitle: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: "700",
    color: colors.navy,
  },
  monthTxCard: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.page,
    padding: 10,
    gap: 4,
  },
  iconActions: { flexDirection: "row", gap: 6, marginTop: 4, justifyContent: "flex-end" },
  secondary: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.md,
    backgroundColor: colors.secondaryBtn,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryText: { color: colors.navy, fontWeight: "700" },
  message: { color: colors.success, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
  empty: { color: colors.muted, fontSize: 14 },
});
}
