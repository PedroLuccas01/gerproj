"use client";

import { Loader2, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/Modal";
import { Button, Field, TextInput } from "@/components/ui";
import { useFeedback } from "@/lib/feedback";
import type { GeocodeAlternative } from "@/lib/geo";
import { useStore } from "@/lib/store";
import type { Client, ClientDraft } from "@/lib/types";

const emptyDraft = (): ClientDraft => ({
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
  radiusMeters: 200,
});

type AddressField = "cep" | "street" | "number" | "complement" | "district" | "city" | "state";

function maskCep(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

function addressKeyOf(draft: Pick<ClientDraft, "cep" | "street" | "number" | "district" | "city" | "state">) {
  return [
    draft.cep.trim(),
    draft.street.trim(),
    draft.number.trim(),
    draft.district.trim(),
    draft.city.trim(),
    draft.state.trim().toUpperCase(),
  ].join("|");
}

const SiteRadiusMap = dynamic(() => import("@/components/SiteRadiusMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-surface-2" />,
});

const RADIUS_MIN = 50;
const RADIUS_MAX = 1000;

function addressLine(client: Client) {
  const cityState = [client.city, client.state].filter(Boolean).join("/");
  const street = [client.street, client.number].filter(Boolean).join(", ");
  return [street, client.district, cityState].filter(Boolean).join(" · ");
}

export default function ClientesPage() {
  const { state, addClient, updateClient, deleteClient } = useStore();
  const { confirm, notify } = useFeedback();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [draft, setDraft] = useState<ClientDraft>(emptyDraft());
  const [locatedKey, setLocatedKey] = useState("");
  const [alternatives, setAlternatives] = useState<GeocodeAlternative[]>([]);
  const [saving, setSaving] = useState(false);
  const [cepStatus, setCepStatus] = useState<"idle" | "loading" | "error">("idle");
  const [geoStatus, setGeoStatus] = useState<"idle" | "loading" | "error">("idle");
  const lastCep = useRef("");
  const draftRef = useRef(draft);

  useEffect(() => {
    draftRef.current = draft;
  });

  function openWith(next: ClientDraft) {
    setDraft(next);
    setLocatedKey(next.latitude != null && next.longitude != null ? addressKeyOf(next) : "");
    setAlternatives([]);
    setCepStatus("idle");
    setGeoStatus("idle");
    lastCep.current = next.cep.replace(/\D/g, "");
    setOpen(true);
  }

  const addressKey = addressKeyOf(draft);
  const canGeocode = Boolean(
    draft.city.trim() && (draft.street.trim() || draft.cep.replace(/\D/g, "").length === 8),
  );
  const needsGeocode = open && canGeocode && cepStatus !== "loading" && addressKey !== locatedKey;

  // Localiza o endereço no mapa enquanto o usuário digita, sem piscar o zoom nem misturar respostas antigas.
  useEffect(() => {
    if (!needsGeocode) return;
    const controller = new AbortController();
    const targetKey = addressKey;
    const timer = window.setTimeout(async () => {
      setGeoStatus("loading");
      try {
        const response = await fetch("/api/geo/geocode", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            cep: draft.cep,
            street: draft.street,
            number: draft.number,
            district: draft.district,
            city: draft.city,
            state: draft.state,
          }),
        });
        const data = (await response.json()) as {
          latitude?: number;
          longitude?: number;
          alternatives?: GeocodeAlternative[];
        };
        if (controller.signal.aborted) return;
        if (!response.ok || data.latitude == null || data.longitude == null) throw new Error();
        setDraft((prev) =>
          addressKeyOf(prev) === targetKey
            ? { ...prev, latitude: data.latitude!, longitude: data.longitude! }
            : prev,
        );
        setLocatedKey(targetKey);
        setAlternatives(data.alternatives ?? []);
        setGeoStatus("idle");
      } catch {
        if (controller.signal.aborted) return;
        setLocatedKey(targetKey);
        setAlternatives([]);
        setGeoStatus("error");
      }
    }, 650);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsGeocode, addressKey]);

  function startCreate() {
    setEditing(null);
    openWith(emptyDraft());
  }

  function startEdit(client: Client) {
    setEditing(client);
    openWith({ ...emptyDraft(), ...client });
  }

  function setAddress(field: AddressField, value: string) {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setAlternatives([]);
    setGeoStatus("idle");
  }

  async function lookupCep(masked: string) {
    const digits = masked.replace(/\D/g, "");
    if (digits.length !== 8 || digits === lastCep.current) return;
    lastCep.current = digits;
    setCepStatus("loading");
    setAlternatives([]);
    try {
      const response = await fetch(`/api/geo/cep/${digits}`);
      const data = (await response.json()) as {
        cep?: string;
        street?: string;
        district?: string;
        city?: string;
        state?: string;
        latitude?: number | null;
        longitude?: number | null;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error);
      const prev = draftRef.current;
      const cityChanged = Boolean(prev.city && data.city && prev.city !== data.city);
      const next: ClientDraft = {
        ...prev,
        cep: data.cep || masked,
        street: data.street || (cityChanged ? "" : prev.street),
        district: data.district || (cityChanged ? "" : prev.district),
        city: data.city || prev.city,
        state: data.state || prev.state,
      };
      if (!next.number.trim() && data.latitude != null && data.longitude != null) {
        next.latitude = data.latitude;
        next.longitude = data.longitude;
        setLocatedKey(addressKeyOf(next));
      }
      setDraft(next);
      setCepStatus("idle");
      document.getElementById("client-address-number")?.focus();
    } catch {
      setCepStatus("error");
    }
  }

  function applyAlternative(alt: GeocodeAlternative) {
    const prev = draftRef.current;
    const next: ClientDraft = {
      ...prev,
      cep: alt.cep || prev.cep,
      district: alt.district || prev.district,
      latitude: alt.latitude,
      longitude: alt.longitude,
    };
    lastCep.current = next.cep.replace(/\D/g, "");
    setDraft(next);
    // Se já havia número preenchido, deixa refinar o ponto na rua escolhida.
    setLocatedKey(next.number.trim() ? "" : addressKeyOf(next));
    setAlternatives([]);
    setGeoStatus("idle");
  }

  async function save() {
    if (!draft.name.trim() || saving) return;
    setSaving(true);
    try {
      // Se o endereço mudou e o mapa ainda não terminou de atualizar, envia null para o servidor geocodificar o endereço novo.
      const coordsMatchAddress = addressKey === locatedKey;
      const payload: ClientDraft = coordsMatchAddress
        ? draft
        : { ...draft, latitude: null, longitude: null };
      const saved = editing ? await updateClient(editing.id, payload) : await addClient(payload);
      setOpen(false);
      const hasAddress = Boolean(saved.city || saved.cep);
      if (hasAddress && (saved.latitude == null || saved.longitude == null)) {
        notify({
          type: "error",
          title: "Endereço salvo sem localização",
          description: "Não foi possível localizar o endereço. Edite o cliente e clique no mapa sobre a empresa.",
        });
      } else {
        notify({
          type: "success",
          title: editing ? "Cliente atualizado" : "Cliente cadastrado",
        });
      }
    } catch (error) {
      notify({
        type: "error",
        title: "Não foi possível salvar",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-shell">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-navy sm:text-2xl">Clientes</h1>
          <p className="text-sm text-muted">Cadastro de cliente.</p>
        </div>
        <Button onClick={startCreate} className="w-full sm:w-auto">
          <Plus className="h-4 w-4" />
          Novo cliente
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface scrollbar-minimal">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-surface-2 text-xs font-semibold uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3">Empresa</th>
              <th className="px-4 py-3">Contato</th>
              <th className="px-4 py-3">E-mail</th>
              <th className="px-4 py-3">Localização</th>
              <th className="px-4 py-3">Projetos</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {state.clients.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-muted">
                  Nenhum cliente cadastrado ainda.
                </td>
              </tr>
            ) : null}
            {state.clients.map((client) => {
              const count = state.projects.filter((p) => p.clientId === client.id).length;
              const located = client.latitude != null && client.longitude != null;
              const line = addressLine(client);
              return (
                <tr key={client.id} className="border-t border-line-subtle">
                  <td className="px-4 py-3 font-medium text-ink">{client.name}</td>
                  <td className="px-4 py-3 text-muted">{client.contact || "—"}</td>
                  <td className="px-4 py-3 text-muted">{client.email || "—"}</td>
                  <td className="px-4 py-3 text-muted">
                    {line ? (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin
                          className={`h-4 w-4 shrink-0 ${located ? "text-emerald-600 dark:text-emerald-400" : "text-amber-500"}`}
                        />
                        <span className="line-clamp-1">{line}</span>
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted">{count}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => startEdit(client)}
                      className="mr-1 rounded p-1 text-muted hover:bg-hover"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirm({
                          title: "Remover cliente",
                          description: `Remover ${client.name}? Projetos vinculados ficarão sem cliente.`,
                          confirmLabel: "Remover",
                          tone: "danger",
                        });
                        if (!ok) return;
                        try {
                          await deleteClient(client.id);
                          notify({ type: "success", title: "Cliente removido" });
                        } catch (error) {
                          notify({
                            type: "error",
                            title: "Não foi possível remover",
                            description: error instanceof Error ? error.message : undefined,
                          });
                        }
                      }}
                      className="rounded p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal
        open={open}
        wide
        onClose={() => setOpen(false)}
        title={editing ? "Editar cliente" : "Novo cliente"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={!draft.name.trim() || saving}>
              {saving ? "Salvando..." : "Salvar"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Nome da empresa" required>
            <TextInput value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Contato">
              <TextInput value={draft.contact} onChange={(e) => setDraft({ ...draft, contact: e.target.value })} />
            </Field>
            <Field label="E-mail">
              <TextInput
                type="email"
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              />
            </Field>
          </div>

          <div className="border-t border-line pt-4">
            <p className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold text-navy">
              <MapPin className="h-4 w-4" />
              Localização
            </p>
            <div className="grid gap-4 sm:grid-cols-6">
              <div className="sm:col-span-2">
                <Field label="CEP">
                  <div className="relative">
                    <TextInput
                      inputMode="numeric"
                      placeholder="00000-000"
                      value={draft.cep}
                      onChange={(e) => {
                        const masked = maskCep(e.target.value);
                        setAddress("cep", masked);
                        if (cepStatus === "error") setCepStatus("idle");
                        void lookupCep(masked);
                      }}
                    />
                    {cepStatus === "loading" ? (
                      <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted" />
                    ) : null}
                  </div>
                  {cepStatus === "error" ? (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">CEP não encontrado.</p>
                  ) : null}
                </Field>
              </div>
              <div className="sm:col-span-4">
                <Field label="Rua">
                  <TextInput value={draft.street} onChange={(e) => setAddress("street", e.target.value)} />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field label="Número">
                  <TextInput
                    id="client-address-number"
                    value={draft.number}
                    onChange={(e) => setAddress("number", e.target.value)}
                  />
                </Field>
              </div>
              <div className="sm:col-span-4">
                <Field label="Complemento">
                  <TextInput
                    value={draft.complement}
                    onChange={(e) => setDraft({ ...draft, complement: e.target.value })}
                  />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field label="Bairro">
                  <TextInput value={draft.district} onChange={(e) => setAddress("district", e.target.value)} />
                </Field>
              </div>
              <div className="sm:col-span-3">
                <Field label="Cidade">
                  <TextInput value={draft.city} onChange={(e) => setAddress("city", e.target.value)} />
                </Field>
              </div>
              <div className="sm:col-span-1">
                <Field label="UF">
                  <TextInput
                    maxLength={2}
                    value={draft.state}
                    onChange={(e) => setAddress("state", e.target.value.toUpperCase())}
                  />
                </Field>
              </div>
            </div>

            {alternatives.length > 1 ? (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-muted">Mais de um local com esse nome:</span>
                {alternatives.map((alt) => (
                  <button
                    key={`${alt.cep}-${alt.district}`}
                    type="button"
                    onClick={() => applyAlternative(alt)}
                    className="rounded border border-line bg-surface-2 px-2 py-1 text-xs font-medium text-navy hover:bg-hover"
                  >
                    {alt.label}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between gap-3">
                <span className="text-[13px] font-semibold text-navy">Raio de chegada</span>
                <span className="rounded bg-surface-2 px-2 py-0.5 text-xs font-semibold tabular-nums text-navy">
                  {draft.radiusMeters} m
                </span>
              </div>
              <input
                type="range"
                min={RADIUS_MIN}
                max={RADIUS_MAX}
                step={10}
                value={Math.min(RADIUS_MAX, Math.max(RADIUS_MIN, draft.radiusMeters))}
                onChange={(e) => setDraft({ ...draft, radiusMeters: Number(e.target.value) })}
                className="w-full accent-[#2563EB]"
                aria-label="Raio de chegada em metros"
              />
              <div className="flex justify-between text-[11px] tabular-nums text-faint">
                <span>{RADIUS_MIN} m</span>
                <span>{RADIUS_MAX} m</span>
              </div>
            </div>

            <div className="relative mt-3 h-72 overflow-hidden rounded-lg border border-line sm:h-80">
              <SiteRadiusMap
                latitude={draft.latitude}
                longitude={draft.longitude}
                radius={draft.radiusMeters}
                onMove={(latitude, longitude) => {
                  const next = { ...draftRef.current, latitude, longitude };
                  setDraft(next);
                  setLocatedKey(addressKeyOf(next));
                  setGeoStatus("idle");
                }}
              />
              {geoStatus === "loading" ? (
                <div className="pointer-events-none absolute left-2 top-2 z-[1000] inline-flex items-center gap-1.5 rounded bg-surface/90 px-2 py-1 text-xs font-medium text-navy shadow">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Localizando...
                </div>
              ) : null}
              {geoStatus === "error" && addressKey !== "" && draft.latitude == null ? (
                <div className="pointer-events-none absolute left-2 top-2 z-[1000] rounded bg-surface/90 px-2 py-1 text-xs font-medium text-amber-700 shadow dark:text-amber-300">
                  Endereço não encontrado. Clique no mapa sobre a empresa.
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
