import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { apiRequest } from "../../src/api/client";
import { useAuth } from "../../src/auth/AuthContext";
import type { ThemeColors } from "../../src/theme";
import { useTheme } from "../../src/theme/ThemeContext";
import { PlaceholderCard, Screen } from "../../src/ui/Screen";

type ShiftExitMode = "end_at_midnight" | "end_on_exit";

const SHIFT_EXIT_OPTIONS: { value: ShiftExitMode; title: string; description: string }[] = [
  {
    value: "end_at_midnight",
    title: "Ao sair do raio da empresa, não finalizar a jornada",
    description:
      "Registra o horário da saída e continua contando. Se o colaborador não voltar nem finalizar, a jornada é encerrada automaticamente na virada do dia (00:00).",
  },
  {
    value: "end_on_exit",
    title: "Ao sair do raio da empresa, encerrar a jornada",
    description: "A jornada é finalizada automaticamente no horário em que o colaborador sai do raio da empresa.",
  },
];

export default function ConfiguracoesScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [mode, setMode] = useState<ShiftExitMode | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    if (!user?.isAdmin) return;
    apiRequest<{ shiftExitMode: ShiftExitMode }>("/api/settings")
      .then((data) => setMode(data.shiftExitMode))
      .catch((err: unknown) =>
        setMessage({ text: err instanceof Error ? err.message : "Não foi possível carregar.", error: true }),
      );
  }, [user?.isAdmin]);

  async function choose(next: ShiftExitMode) {
    if (saving || next === mode) return;
    const previous = mode;
    setMode(next);
    setSaving(true);
    setMessage(null);
    try {
      const data = await apiRequest<{ shiftExitMode: ShiftExitMode }>("/api/settings", {
        method: "PATCH",
        body: { shiftExitMode: next },
      });
      setMode(data.shiftExitMode);
      setMessage({ text: "Configuração salva.", error: false });
    } catch (err) {
      setMode(previous);
      setMessage({ text: err instanceof Error ? err.message : "Não foi possível salvar.", error: true });
    } finally {
      setSaving(false);
    }
  }

  if (!user?.isAdmin) {
    return (
      <Screen title="Configuração">
        <PlaceholderCard text="Apenas administradores podem acessar as configurações." />
      </Screen>
    );
  }

  return (
    <Screen title="Configuração" subtitle="Regras gerais do sistema, organizadas por assunto.">
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Jornada de trabalho</Text>
        <Text style={styles.sectionText}>
          O que acontece com a jornada em andamento quando o colaborador sai do raio da empresa.
        </Text>
        {mode === null && !message ? <ActivityIndicator color={colors.brand} /> : null}
        {mode !== null
          ? SHIFT_EXIT_OPTIONS.map((option) => {
              const selected = option.value === mode;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected, disabled: saving }}
                  disabled={saving}
                  onPress={() => void choose(option.value)}
                  style={[styles.option, selected && styles.optionSelected]}
                >
                  <View style={[styles.radio, selected && styles.radioSelected]}>
                    {selected ? <View style={styles.radioDot} /> : null}
                  </View>
                  <View style={styles.optionBody}>
                    <Text style={styles.optionTitle}>{option.title}</Text>
                    <Text style={styles.optionText}>{option.description}</Text>
                  </View>
                </Pressable>
              );
            })
          : null}
        {message ? (
          <Text style={[styles.message, { color: message.error ? colors.danger : colors.muted }]}>
            {message.text}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    section: {
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.card,
      padding: 16,
      gap: 10,
    },
    sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.navy },
    sectionText: { fontSize: 13, lineHeight: 18, color: colors.muted },
    option: {
      flexDirection: "row",
      gap: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.line,
      padding: 12,
    },
    optionSelected: { borderColor: colors.brand },
    radio: {
      marginTop: 2,
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 1.5,
      borderColor: colors.line,
      alignItems: "center",
      justifyContent: "center",
    },
    radioSelected: { borderColor: colors.brand, backgroundColor: colors.brand },
    radioDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#FFFFFF" },
    optionBody: { flex: 1, gap: 2 },
    optionTitle: { fontSize: 14, fontWeight: "600", color: colors.text },
    optionText: { fontSize: 12, lineHeight: 17, color: colors.muted },
    message: { fontSize: 13 },
  });
}
