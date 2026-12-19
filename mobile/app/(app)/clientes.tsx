import { Ionicons } from "@expo/vector-icons";
import { useMemo, useRef, useState } from "react";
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
import { getCurrentCoords } from "../../src/lib/geo";
import type { Client } from "../../src/types";
import type { ThemeColors } from "../../src/theme";
import { useTheme } from "../../src/theme/ThemeContext";
import { Field, FormModal } from "../../src/ui/FormModal";
import { IconAction } from "../../src/ui/IconAction";

type Draft = {
  name: string;
  contact: string;
  email: string;
  cep: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
  radius: string;
};

type AddressField = "cep" | "street" | "number" | "district" | "city" | "state";

const emptyDraft = (): Draft => ({
  name: "",
  contact: "",
  email: "",
  cep: "",
  street: "",
  number: "",
  complement: "",
  district: "",
  city: "",
  state: "",
  latitude: null,
  longitude: null,
  radius: "200",
});

function maskCep(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

function addressLine(client: Client) {
  const street = [client.street, client.number].filter(Boolean).join(", ");
  const cityState = [client.city, client.state].filter(Boolean).join("/");
  return [street, client.district, cityState].filter(Boolean).join(" · ");
}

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
  const [cepStatus, setCepStatus] = useState<"idle" | "loading" | "error">("idle");
  const [locating, setLocating] = useState(false);
  const lastCep = useRef("");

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
    lastCep.current = "";
    setCepStatus("idle");
    setOpen(true);
  }

  function startEdit(client: Client) {
    setEditing(client);
    setDraft({
      name: client.name,
      contact: client.contact ?? "",
      email: client.email ?? "",
      cep: client.cep ?? "",
      street: client.street ?? "",
      number: client.number ?? "",
      complement: client.complement ?? "",
      district: client.district ?? "",
      city: client.city ?? "",
      state: client.state ?? "",
      latitude: client.latitude ?? null,
      longitude: client.longitude ?? null,
      radius: String(client.radiusMeters ?? 200),
    });
    lastCep.current = (client.cep ?? "").replace(/\D/g, "");
    setCepStatus("idle");
    setOpen(true);
  }

  /** Endereço mudou: limpa coordenadas para o servidor localizar de novo. */
  function setAddress(field: AddressField, value: string) {
    setDraft((prev) => ({ ...prev, [field]: value, latitude: null, longitude: null }));
  }

  async function lookupCep(masked: string) {
    const digits = masked.replace(/\D/g, "");
    if (digits.length !== 8 || digits === lastCep.current) return;
    lastCep.current = digits;
    setCepStatus("loading");
    try {
      const data = await apiRequest<{
        street?: string;
        district?: string;
        city?: string;
        state?: string;
        latitude?: number | null;
        longitude?: number | null;
      }>(`/api/geo/cep/${digits}`);
      setDraft((prev) => {
        const cityChanged = Boolean(prev.city && data.city && prev.city !== data.city);
        const keepCoords = !prev.number.trim() && data.latitude != null && data.longitude != null;
        return {
          ...prev,
          street: data.street || (cityChanged ? "" : prev.street),
          district: data.district || (cityChanged ? "" : prev.district),
          city: data.city || prev.city,
          state: data.state || prev.state,
          latitude: keepCoords ? data.latitude! : null,
          longitude: keepCoords ? data.longitude! : null,
        };
      });
      setCepStatus("idle");
    } catch {
      setCepStatus("error");
    }
  }

  async function useCurrentLocation() {
    setLocating(true);
    try {
      const here = await getCurrentCoords();
      if (!here) {
        Alert.alert("Localização indisponível", "Ative a localização do aparelho e tente de novo.");
        return;
      }
      setDraft((prev) => ({ ...prev, latitude: here.latitude, longitude: here.longitude }));
    } finally {
      setLocating(false);
    }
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
        cep: draft.cep,
        street: draft.street,
        number: draft.number,
        complement: draft.complement,
        district: draft.district,
        city: draft.city,
        state: draft.state,
        latitude: draft.latitude,
        longitude: draft.longitude,
        radiusMeters: Number(draft.radius) || 200,
      };
      const saved = editing
        ? await apiRequest<Client>(`/api/clients/${editing.id}`, { method: "PATCH", body })
        : await apiRequest<Client>("/api/clients", { method: "POST", body });
      setOpen(false);
      await reload();
      const hasAddress = Boolean(saved.city || saved.cep);
      setMessage(
        hasAddress && saved.latitude == null
          ? "Endereço salvo, mas não foi localizado no mapa. Use a localização atual na empresa."
          : editing
            ? "Cliente atualizado."
            : "Cliente criado.",
      );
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
                {addressLine(item) ? (
                  <View style={styles.addressRow}>
                    <Ionicons
                      name="location-outline"
                      size={13}
                      color={item.latitude != null ? colors.success : colors.muted}
                    />
                    <Text style={styles.cardMeta} numberOfLines={2}>
                      {addressLine(item)}
                    </Text>
                  </View>
                ) : null}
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

        <View style={styles.sectionRow}>
          <Ionicons name="location-outline" size={16} color={colors.navy} />
          <Text style={styles.sectionTitle}>Localização</Text>
        </View>
        <Field
          label="CEP"
          value={draft.cep}
          placeholder="00000-000"
          keyboardType="numeric"
          onChangeText={(value) => {
            const masked = maskCep(value);
            setAddress("cep", masked);
            if (cepStatus === "error") setCepStatus("idle");
            void lookupCep(masked);
          }}
        />
        {cepStatus === "loading" ? <ActivityIndicator color={colors.brand} /> : null}
        {cepStatus === "error" ? <Text style={styles.error}>CEP não encontrado.</Text> : null}
        <Field label="Rua" value={draft.street} onChangeText={(value) => setAddress("street", value)} />
        <View style={styles.fieldRow}>
          <View style={{ flex: 1 }}>
            <Field label="Número" value={draft.number} onChangeText={(value) => setAddress("number", value)} />
          </View>
          <View style={{ flex: 2 }}>
            <Field
              label="Complemento"
              value={draft.complement}
              onChangeText={(complement) => setDraft((prev) => ({ ...prev, complement }))}
            />
          </View>
        </View>
        <Field label="Bairro" value={draft.district} onChangeText={(value) => setAddress("district", value)} />
        <View style={styles.fieldRow}>
          <View style={{ flex: 3 }}>
            <Field label="Cidade" value={draft.city} onChangeText={(value) => setAddress("city", value)} />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="UF"
              value={draft.state}
              onChangeText={(value) => setAddress("state", value.toUpperCase().slice(0, 2))}
            />
          </View>
        </View>
        <Field
          label="Raio (m)"
          value={draft.radius}
          keyboardType="numeric"
          onChangeText={(radius) => setDraft((prev) => ({ ...prev, radius: radius.replace(/\D/g, "") }))}
        />
        <View style={styles.locationRow}>
          <Ionicons
            name={draft.latitude != null ? "checkmark-circle" : "ellipse-outline"}
            size={16}
            color={draft.latitude != null ? colors.success : colors.muted}
          />
          <Text style={styles.locationText} numberOfLines={1}>
            {draft.latitude != null && draft.longitude != null
              ? `${draft.latitude.toFixed(5)}, ${draft.longitude.toFixed(5)}`
              : "Sem coordenadas"}
          </Text>
          <IconAction
            name="locate"
            label="Usar localização atual"
            disabled={locating}
            onPress={() => void useCurrentLocation()}
          />
        </View>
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
  addressRow: { flexDirection: "row", alignItems: "center", gap: 4, paddingRight: 8 },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  sectionTitle: { fontSize: 14, fontWeight: "700", color: colors.navy },
  fieldRow: { flexDirection: "row", gap: 8 },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 6,
    paddingLeft: 10,
    paddingVertical: 4,
    paddingRight: 4,
  },
  locationText: { flex: 1, fontSize: 12, color: colors.muted },
  empty: { color: colors.muted, fontSize: 14 },
  message: { color: colors.success, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
});
}
