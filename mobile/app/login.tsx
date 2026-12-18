import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../src/auth/AuthContext";
import { t } from "../src/i18n";
import { radius } from "../src/theme";
import { useTheme } from "../src/theme/ThemeContext";
import { ThemeToggle } from "../src/ui/ThemeToggle";

type Mode = "signin" | "signup";

export default function LoginScreen() {
  const { login, signup } = useAuth();
  const { colors, theme } = useTheme();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isDark = theme === "dark";
  const pageBg = isDark ? colors.page : colors.white;
  const titleColor = isDark ? colors.text : "#0F172A";
  const subtitleColor = isDark ? colors.muted : "#64748B";
  const labelColor = isDark ? colors.text : "#334155";
  const inputBg = isDark ? colors.page : colors.white;
  const inputBorder = isDark ? colors.line : "#E2E8F0";
  const iconColor = isDark ? colors.faint : "#94A3B8";
  const brand = colors.brand;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        safe: { flex: 1, backgroundColor: pageBg },
        flex: { flex: 1 },
        scroll: {
          flexGrow: 1,
          justifyContent: "center",
          paddingHorizontal: 24,
          paddingVertical: 20,
        },
        topBar: { alignItems: "flex-end", marginBottom: 8 },
        content: {
          maxWidth: 400,
          width: "100%",
          alignSelf: "center",
        },
        brand: { alignItems: "center", marginBottom: 28 },
        logo: { width: 64, height: 64, marginBottom: 12 },
        brandTitle: {
          fontSize: 15,
          fontWeight: "800",
          letterSpacing: 2.2,
          color: titleColor,
          textTransform: "uppercase",
        },
        brandSlogan: {
          marginTop: 4,
          fontSize: 13,
          fontWeight: "500",
          fontStyle: "italic",
          color: subtitleColor,
        },
        heading: {
          fontSize: 26,
          fontWeight: "700",
          color: titleColor,
          textAlign: "center",
          letterSpacing: -0.3,
        },
        subtitle: {
          marginTop: 8,
          fontSize: 14,
          color: subtitleColor,
          textAlign: "center",
          lineHeight: 20,
        },
        form: { marginTop: 28, gap: 14 },
        field: { gap: 6 },
        label: { fontSize: 13, fontWeight: "600", color: labelColor },
        inputWrap: {
          position: "relative",
          justifyContent: "center",
        },
        input: {
          borderWidth: 1,
          borderColor: inputBorder,
          borderRadius: radius.md,
          paddingVertical: 12,
          paddingLeft: 42,
          paddingRight: 14,
          backgroundColor: inputBg,
          color: colors.text,
          fontSize: 14,
          minHeight: 46,
        },
        inputWithToggle: { paddingRight: 44 },
        leftIcon: { position: "absolute", left: 14, zIndex: 1 },
        eyeBtn: {
          position: "absolute",
          right: 10,
          zIndex: 1,
          width: 36,
          height: 36,
          alignItems: "center",
          justifyContent: "center",
        },
        button: {
          marginTop: 4,
          backgroundColor: brand,
          borderRadius: radius.md,
          minHeight: 48,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
        },
        buttonDisabled: { opacity: 0.6 },
        buttonText: { color: colors.white, fontWeight: "700", fontSize: 14 },
        error: { color: colors.danger, fontSize: 13 },
        info: { color: colors.success, fontSize: 13 },
        switchRow: {
          marginTop: 20,
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: 4,
        },
        switchText: { fontSize: 14, color: subtitleColor },
        switchLink: { fontSize: 14, fontWeight: "700", color: brand },
        footer: {
          marginTop: 28,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          paddingHorizontal: 12,
        },
        footerText: {
          fontSize: 11,
          color: isDark ? colors.faint : "#94A3B8",
          textAlign: "center",
          flexShrink: 1,
        },
      }),
    [
      pageBg,
      titleColor,
      subtitleColor,
      labelColor,
      inputBg,
      inputBorder,
      brand,
      colors,
      isDark,
    ],
  );

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setInfo(null);
  }

  async function onSubmit() {
    setError(null);
    setInfo(null);
    if (!email.trim() || !password) {
      setError(t.informeEmailSenha);
      return;
    }
    if (mode === "signup") {
      if (name.trim().length < 3) {
        setError("Informe o nome completo.");
        return;
      }
      if (password.length < 6) {
        setError("A senha deve ter pelo menos 6 caracteres.");
        return;
      }
      if (password !== confirm) {
        setError("As senhas nao coincidem.");
        return;
      }
    }
    setSubmitting(true);
    try {
      if (mode === "signup") {
        const err = await signup(name, email, password);
        if (err) {
          if (err.includes("Aguarde a aprovacao")) {
            setInfo(err);
            setMode("signin");
            setPassword("");
            setConfirm("");
          } else {
            setError(err);
          }
        }
      } else {
        const err = await login(email, password);
        if (err) setError(err);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topBar}>
            <ThemeToggle compact />
          </View>

          <View style={styles.content}>
            <View style={styles.brand}>
              <Image
                source={
                  isDark
                    ? require("../assets/capsula-icon.png")
                    : require("../assets/capsula-icon-light.png")
                }
                style={styles.logo}
                resizeMode="contain"
                accessibilityLabel="Capsula Tecnologia"
              />
              <Text style={styles.brandTitle}>CAPSULA</Text>
              <Text style={styles.brandSlogan}>Tecnologia</Text>
            </View>

            {mode === "signin" ? (
              <>
                <Text style={styles.heading}>Bem-vindo de volta!</Text>
                <Text style={styles.subtitle}>Faça login para continuar na sua conta.</Text>
              </>
            ) : (
              <>
                <Text style={styles.heading}>Crie sua conta</Text>
                <Text style={styles.subtitle}>Comece sua experiência cadastrando um acesso.</Text>
              </>
            )}

            <View style={styles.form}>
              {mode === "signup" ? (
                <View style={styles.field}>
                  <Text style={styles.label}>Nome completo</Text>
                  <View style={styles.inputWrap}>
                    <Ionicons name="person-outline" size={16} color={iconColor} style={styles.leftIcon} />
                    <TextInput
                      placeholder="Ex: Pedro Luccas"
                      placeholderTextColor={iconColor}
                      style={styles.input}
                      value={name}
                      onChangeText={setName}
                    />
                  </View>
                </View>
              ) : null}

              <View style={styles.field}>
                <Text style={styles.label}>{mode === "signin" ? "E-mail ou usuário" : "E-mail"}</Text>
                <View style={styles.inputWrap}>
                  <Ionicons name="mail-outline" size={16} color={iconColor} style={styles.leftIcon} />
                  <TextInput
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    placeholder={mode === "signin" ? "seu@email.com ou usuário" : "seu@email.com"}
                    placeholderTextColor={iconColor}
                    style={styles.input}
                    value={email}
                    onChangeText={setEmail}
                  />
                </View>
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Senha</Text>
                <View style={styles.inputWrap}>
                  <Ionicons name="lock-closed-outline" size={16} color={iconColor} style={styles.leftIcon} />
                  <TextInput
                    secureTextEntry={!showPassword}
                    placeholder={mode === "signin" ? "Sua senha" : "Informe sua senha"}
                    placeholderTextColor={iconColor}
                    style={[styles.input, styles.inputWithToggle]}
                    value={password}
                    onChangeText={setPassword}
                    onSubmitEditing={() => {
                      if (mode === "signin") void onSubmit();
                    }}
                  />
                  <Pressable
                    style={styles.eyeBtn}
                    onPress={() => setShowPassword((v) => !v)}
                    accessibilityLabel={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  >
                    <Ionicons
                      name={showPassword ? "eye-off-outline" : "eye-outline"}
                      size={18}
                      color={iconColor}
                    />
                  </Pressable>
                </View>
              </View>

              {mode === "signup" ? (
                <View style={styles.field}>
                  <Text style={styles.label}>Confirmar senha</Text>
                  <View style={styles.inputWrap}>
                    <Ionicons name="lock-closed-outline" size={16} color={iconColor} style={styles.leftIcon} />
                    <TextInput
                      secureTextEntry={!showPassword}
                      placeholder="Repita a senha"
                      placeholderTextColor={iconColor}
                      style={styles.input}
                      value={confirm}
                      onChangeText={setConfirm}
                    />
                  </View>
                </View>
              ) : null}

              {error ? <Text style={styles.error}>{error}</Text> : null}
              {info ? <Text style={styles.info}>{info}</Text> : null}

              <Pressable
                style={[styles.button, submitting && styles.buttonDisabled]}
                disabled={submitting}
                onPress={() => void onSubmit()}
              >
                {submitting ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <>
                    {mode === "signin" ? (
                      <Ionicons name="lock-closed" size={16} color={colors.white} />
                    ) : null}
                    <Text style={styles.buttonText}>
                      {mode === "signup" ? "Criar conta" : t.entrar}
                    </Text>
                  </>
                )}
              </Pressable>
            </View>

            {mode === "signin" ? (
              <View style={styles.switchRow}>
                <Text style={styles.switchText}>Não tem uma conta?</Text>
                <Pressable onPress={() => switchMode("signup")}>
                  <Text style={styles.switchLink}>Crie sua conta</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.switchRow}>
                <Text style={styles.switchText}>Já tem uma conta?</Text>
                <Pressable onPress={() => switchMode("signin")}>
                  <Text style={styles.switchLink}>Entrar</Text>
                </Pressable>
              </View>
            )}

            <View style={styles.footer}>
              <Ionicons name="shield-checkmark-outline" size={14} color={isDark ? colors.faint : "#94A3B8"} />
              <Text style={styles.footerText}>
                Seus dados estão protegidos com criptografia de ponta a ponta
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
