import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { apiRequest } from "../../src/api/client";
import { useAuth } from "../../src/auth/AuthContext";
import type { ThemeColors } from "../../src/theme";
import { useTheme } from "../../src/theme/ThemeContext";
import { PlaceholderCard, Screen } from "../../src/ui/Screen";

type ShiftExitMode = "end_at_midnight" | "end_on_exit";

const SHIFT_EXIT_OPTIONS: { value: ShiftExitMode; title: string }[] = [
  { value: "end_at_midnight", title: "Ao sair do raio da empresa, não finalizar a jornada" },
  { value: "end_on_exit", title: "Ao sair do raio da empresa, encerrar a jornada" },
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
    <Screen title="Configuração">
      {mode === null && !message ? <ActivityIndicator color={colors.brand} /> : null}
      {mode !== null ? (
        <View style={styles.group}>
          <Text style={styles.legend}>Jornada de trabalho</Text>
          {SHIFT_EXIT_OPTIONS.map((option) => {
            const selected = option.value === mode;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: saving }}
                disabled={saving}
                onPress={() => void choose(option.value)}
                style={styles.option}
              >
                <View style={[styles.radio, selected && styles.radioSelected]}>
                  {selected ? <View style={styles.radioDot} /> : null}
                </View>
                <Text style={styles.optionText}>{option.title}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {message ? (
        <Text style={[styles.message, { color: message.error ? colors.danger : colors.muted }]}>
          {message.text}
        </Text>
      ) : null}
    </Screen>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    group: {
      marginTop: 10,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.line,
      paddingHorizontal: 14,
      paddingTop: 16,
      paddingBottom: 6,
      gap: 4,
    },
    legend: {
      position: "absolute",
      top: -10,
      left: 10,
      paddingHorizontal: 6,
      backgroundColor: colors.page,
      fontSize: 13,
      color: colors.text,
    },
    option: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
    radio: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 1.5,
      borderColor: colors.muted,
      alignItems: "center",
      justifyContent: "center",
    },
    radioSelected: { borderColor: colors.brand },
    radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.brand },
    optionText: { flex: 1, fontSize: 14, color: colors.text },
    message: { fontSize: 13 },
  });
}
