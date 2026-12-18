import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { apiRequest } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useTheme } from "../theme/ThemeContext";
import { Field, FormModal } from "./FormModal";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function UserAvatar() {
  const { user, logout } = useAuth();
  const { colors, theme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        avatar: {
          width: 32,
          height: 32,
          borderRadius: 999,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme === "dark" ? "rgba(37,99,235,0.35)" : "#DBEAFE",
          marginLeft: 2,
        },
        initials: {
          fontSize: 10,
          fontWeight: "700",
          color: theme === "dark" ? "#93C5FD" : "#1D4ED8",
        },
        backdrop: {
          flex: 1,
          backgroundColor: "rgba(15,23,42,0.25)",
          justifyContent: "flex-start",
          alignItems: "flex-end",
          paddingTop: 56,
          paddingRight: 10,
        },
        menu: {
          minWidth: 180,
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: 6,
          paddingVertical: 4,
          shadowColor: "#000",
          shadowOpacity: 0.12,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 4 },
          elevation: 4,
        },
        menuItem: {
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 12,
          paddingVertical: 12,
        },
        menuText: { fontSize: 13, color: colors.text, fontWeight: "500" },
        dangerText: { fontSize: 13, color: colors.danger, fontWeight: "600" },
        passwordError: { color: colors.danger, fontSize: 13 },
      }),
    [colors, theme],
  );

  if (!user) return null;

  async function savePassword() {
    if (newPassword.length < 6) {
      setPasswordError("A nova senha deve ter pelo menos 6 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("As senhas novas nao coincidem.");
      return;
    }
    setPasswordSaving(true);
    setPasswordError(null);
    try {
      await apiRequest("/api/auth/password", {
        method: "POST",
        body: { currentPassword, newPassword },
      });
      setPasswordOpen(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : "Falha ao alterar senha");
    } finally {
      setPasswordSaving(false);
    }
  }

  return (
    <>
      <Pressable
        style={styles.avatar}
        onPress={() => setMenuOpen(true)}
        accessibilityLabel="Perfil"
        hitSlop={6}
      >
        <Text style={styles.initials}>{initials(user.name)}</Text>
      </Pressable>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuOpen(false)}>
          <View style={styles.menu}>
            <Pressable
              style={styles.menuItem}
              onPress={() => {
                setMenuOpen(false);
                setPasswordError(null);
                setPasswordOpen(true);
              }}
            >
              <Ionicons name="key-outline" size={16} color={colors.muted} />
              <Text style={styles.menuText}>Alterar senha</Text>
            </Pressable>
            <Pressable
              style={styles.menuItem}
              onPress={() => {
                setMenuOpen(false);
                void logout();
              }}
            >
              <Ionicons name="log-out-outline" size={16} color={colors.danger} />
              <Text style={styles.dangerText}>Sair</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      <FormModal
        open={passwordOpen}
        title="Alterar senha"
        onClose={() => setPasswordOpen(false)}
        onSubmit={() => void savePassword()}
        submitting={passwordSaving}
      >
        <Field
          label="Senha atual"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
        />
        <Field
          label="Nova senha"
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
        />
        <Field
          label="Confirmar nova senha"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
        />
        {passwordError ? <Text style={styles.passwordError}>{passwordError}</Text> : null}
      </FormModal>
    </>
  );
}
