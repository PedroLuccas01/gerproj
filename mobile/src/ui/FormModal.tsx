import { useMemo } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { radius } from "../theme";
import { useTheme } from "../theme/ThemeContext";

export function FormModal({
  open,
  title,
  onClose,
  onSubmit,
  submitting,
  children,
  submitLabel = "Salvar",
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  submitting?: boolean;
  children: React.ReactNode;
  submitLabel?: string;
}) {
  const { colors } = useTheme();
  const styles = useMemo(
    () =>
      StyleSheet.create({
        backdrop: {
          flex: 1,
          backgroundColor: "rgba(15,23,42,0.55)",
          justifyContent: "flex-end",
        },
        sheet: {
          maxHeight: "88%",
          backgroundColor: colors.card,
          borderTopLeftRadius: radius.sheet,
          borderTopRightRadius: radius.sheet,
          paddingTop: 16,
          paddingBottom: 20,
        },
        title: {
          fontSize: 18,
          fontWeight: "700",
          color: colors.navy,
          paddingHorizontal: 16,
          marginBottom: 8,
        },
        body: { paddingHorizontal: 16, paddingBottom: 12, gap: 10 },
        actions: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 8 },
        primary: {
          flex: 1,
          minHeight: 46,
          borderRadius: radius.md,
          backgroundColor: colors.brand,
          alignItems: "center",
          justifyContent: "center",
        },
        primaryText: { color: colors.white, fontWeight: "700" },
        secondary: {
          flex: 1,
          minHeight: 46,
          borderRadius: radius.md,
          backgroundColor: colors.secondaryBtn,
          alignItems: "center",
          justifyContent: "center",
        },
        secondaryText: { color: colors.navy, fontWeight: "700" },
        disabled: { opacity: 0.7 },
      }),
    [colors],
  );

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>{title}</Text>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          <View style={styles.actions}>
            <Pressable style={styles.secondary} onPress={onClose} disabled={submitting}>
              <Text style={styles.secondaryText}>Cancelar</Text>
            </Pressable>
            <Pressable
              style={[styles.primary, submitting && styles.disabled]}
              onPress={onSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.primaryText}>{submitLabel}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  multiline,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  multiline?: boolean;
  keyboardType?: "default" | "email-address" | "phone-pad" | "numeric";
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 13, fontWeight: "600", color: colors.text }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        secureTextEntry={secureTextEntry}
        multiline={multiline}
        keyboardType={keyboardType}
        autoCapitalize={keyboardType === "email-address" ? "none" : "sentences"}
        style={{
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: radius.md,
          paddingHorizontal: 12,
          paddingVertical: 11,
          backgroundColor: colors.control,
          color: colors.text,
          minHeight: multiline ? 90 : undefined,
          textAlignVertical: multiline ? "top" : "center",
        }}
      />
    </View>
  );
}

export function ChoiceRow({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 13, fontWeight: "600", color: colors.text }}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((option) => {
          const active = option.value === value;
          return (
            <Pressable
              key={option.value}
              style={{
                borderWidth: 1,
                borderColor: active ? colors.brand : colors.line,
                borderRadius: radius.md,
                paddingHorizontal: 12,
                paddingVertical: 8,
                backgroundColor: active ? colors.brand : colors.control,
              }}
              onPress={() => onChange(option.value)}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: active ? colors.white : colors.text,
                }}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
