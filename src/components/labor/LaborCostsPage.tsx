"use client";

import { Clock3, Pencil, Plus, Settings2, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/Modal";
import { ScheduleGrid } from "@/components/labor/ScheduleGrid";
import { Button, Field, Select, TextInput } from "@/components/ui";
import { AREA_LABEL } from "@/lib/constants";
import { useFeedback } from "@/lib/feedback";
import { formatBRL, parseBRL } from "@/lib/format";
import {
  ALLOWANCE_TYPES,
  allowanceLabel,
  defaultSchedule,
  scheduleError,
  summarizeLaborCost,
  type AllowanceEntry,
  type AllowanceType,
  type ScheduleDay,
} from "@/lib/labor-cost";
import { useStore } from "@/lib/store";
import type { Area } from "@/lib/types";

type LaborItem = {
  id: string;
  collaboratorId: string;
  name: string;
  role: string;
  area: Area;
  active: boolean;
  salary: number;
  entries: AllowanceEntry[];
  days: ScheduleDay[];
  summary: {
    weeklyDays: number;
    weeklyHours: number;
    monthlyDays: number;
    monthlyHours: number;
    salaryHourly: number;
    salaryDaily: number;
    transportMonthly: number;
    transportDaily: number;
    mealMonthly: number;
    mealDaily: number;
    hourlyCost: number;
    dailyCost: number;
  };
};

type Draft = {
  collaboratorId: string;
  salary: string;
  entries: AllowanceEntry[];
  days: ScheduleDay[];
};

function emptyDraft(days: ScheduleDay[]): Draft {
  return {
    collaboratorId: "",
    salary: "",
    entries: [],
    days,
  };
}

function money(value: number) {
  return `R$ ${formatBRL(value)}`;
}

function amount(value: number) {
  const rounded = Math.round(value * 100) / 100;
  const digits = Math.abs(rounded - Math.round(rounded)) < 0.001 ? 0 : 2;
  return rounded.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: 2 });
}

function entriesLabel(entries: AllowanceEntry[]) {
  if (!entries.length) return "—";
  return entries.map((entry) => `${allowanceLabel(entry.type)} ${money(entry.amount)}`).join(" · ");
}

export function LaborCostsPage() {
  const router = useRouter();
  const { state } = useStore();
  const { confirm, notify } = useFeedback();
  const [settingsDays, setSettingsDays] = useState<ScheduleDay[]>(defaultSchedule());
  const [settingsDraft, setSettingsDraft] = useState<ScheduleDay[]>(defaultSchedule());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [items, setItems] = useState<LaborItem[] | null>(null);
  const [error, setError] = useState("");
  const [editor, setEditor] = useState<LaborItem | null | "new">(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft(defaultSchedule()));
  const [entryOpen, setEntryOpen] = useState(false);
  const [entryType, setEntryType] = useState<AllowanceType | "">("");
  const [entryAmount, setEntryAmount] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/labor-costs");
    const data = (await response.json()) as {
      settings?: { days: ScheduleDay[] };
      items?: LaborItem[];
      error?: string;
    };
    if (!response.ok) throw new Error(data.error || "Não foi possível carregar os custos.");
    const days = data.settings?.days?.length ? data.settings.days : defaultSchedule();
    setSettingsDays(days);
    setItems(data.items ?? []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    load().catch((err: unknown) => {
      if (cancelled) return;
      setError(err instanceof Error ? err.message : "Não foi possível carregar os custos.");
      setItems([]);
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  const availableCollaborators = useMemo(() => {
    const used = new Set((items ?? []).map((item) => item.collaboratorId));
    return state.collaborators
      .filter((person) => !used.has(person.id))
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [items, state.collaborators]);

  const preview = useMemo(() => {
    return summarizeLaborCost({
      salary: parseBRL(draft.salary),
      entries: draft.entries,
      days: draft.days,
    });
  }, [draft]);

  function resetEntryForm() {
    setEntryOpen(false);
    setEntryType("");
    setEntryAmount("");
  }

  function openCreate() {
    setEditor("new");
    setDraft(emptyDraft(settingsDays.map((day) => ({ ...day }))));
    resetEntryForm();
  }

  function openEdit(item: LaborItem) {
    setEditor(item);
    setDraft({
      collaboratorId: item.collaboratorId,
      salary: formatBRL(item.salary),
      entries: item.entries.map((entry) => ({ ...entry })),
      days: item.days.map((day) => ({ ...day })),
    });
    resetEntryForm();
  }

  function addEntry() {
    if (entryType !== "transporte" && entryType !== "refeicao") {
      notify({ type: "error", title: "Selecione o lançamento" });
      return;
    }
    const value = parseBRL(entryAmount);
    if (value <= 0) {
      notify({ type: "error", title: "Informe o valor do lançamento" });
      return;
    }
    setDraft((current) => ({
      ...current,
      entries: [
        ...current.entries.filter((entry) => entry.type !== entryType),
        { type: entryType, amount: value },
      ],
    }));
    resetEntryForm();
  }

  async function saveSettings() {
    const invalid = scheduleError(settingsDraft);
    if (invalid) {
      notify({ type: "error", title: "Jornada inválida", description: invalid });
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/labor-costs/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days: settingsDraft }),
      });
      const data = (await response.json()) as { days?: ScheduleDay[]; error?: string };
      if (!response.ok) throw new Error(data.error || "Não foi possível salvar a jornada.");
      setSettingsDays(data.days ?? settingsDraft);
      setSettingsOpen(false);
      notify({ type: "success", title: "Jornada padrão salva" });
    } catch (err) {
      notify({
        type: "error",
        title: "Não foi possível salvar",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveCost() {
    const invalid = scheduleError(draft.days);
    const salary = parseBRL(draft.salary);
    if (editor === "new" && !draft.collaboratorId) {
      notify({ type: "error", title: "Selecione o colaborador" });
      return;
    }
    if (salary <= 0) {
      notify({ type: "error", title: "Informe o salário mensal" });
      return;
    }
    if (invalid) {
      notify({ type: "error", title: "Jornada inválida", description: invalid });
      return;
    }
    const payload = {
      collaboratorId: draft.collaboratorId,
      salary,
      entries: draft.entries,
      days: draft.days,
    };
    setSaving(true);
    try {
      const response = await fetch(editor === "new" ? "/api/labor-costs" : `/api/labor-costs/${editor?.id}`, {
        method: editor === "new" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as LaborItem & { error?: string };
      if (!response.ok) throw new Error(data.error || "Não foi possível salvar o custo.");
      setItems((current) => {
        const list = current ?? [];
        if (editor === "new") return [...list, data].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
        return list.map((item) => (item.id === data.id ? data : item));
      });
      setEditor(null);
      notify({ type: "success", title: editor === "new" ? "Custo lançado" : "Custo atualizado" });
    } catch (err) {
      notify({
        type: "error",
        title: "Não foi possível salvar",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  }

  async function removeCost(item: LaborItem) {
    const ok = await confirm({
      title: "Excluir custo",
      description: `Excluir o custo lançado de ${item.name}?`,
      confirmLabel: "Excluir",
      tone: "danger",
    });
    if (!ok) return;
    try {
      const response = await fetch(`/api/labor-costs/${item.id}`, { method: "DELETE" });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Não foi possível excluir.");
      setItems((current) => (current ?? []).filter((row) => row.id !== item.id));
      notify({ type: "success", title: "Custo excluído" });
    } catch (err) {
      notify({
        type: "error",
        title: "Não foi possível excluir",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  }

  const editing = editor && editor !== "new" ? editor : null;

  return (
    <div className="page-shell">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-navy sm:text-2xl">Custos dos colaboradores</h1>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="secondary" className="w-full sm:w-auto" onClick={() => router.push("/custos/jornadas")}>
            <Clock3 className="h-4 w-4" />
            Jornadas
          </Button>
          <Button
            variant="secondary"
            className="w-full sm:w-auto"
            onClick={() => {
              setSettingsDraft(settingsDays.map((day) => ({ ...day })));
              setSettingsOpen(true);
            }}
          >
            <Settings2 className="h-4 w-4" />
            Jornada padrão
          </Button>
          <Button className="w-full sm:w-auto" onClick={openCreate} disabled={!availableCollaborators.length}>
            <Plus className="h-4 w-4" />
            Lançar custo
          </Button>
        </div>
      </div>

      {items === null ? (
        <p className="text-sm text-muted">Carregando custos...</p>
      ) : error ? (
        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
      ) : !items.length ? (
        <div className="rounded-xl border border-dashed border-line px-4 py-10 text-center">
          <p className="text-sm text-muted">Nenhum custo lançado ainda.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface scrollbar-minimal">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="bg-surface-2 text-xs font-semibold uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3">Colaborador</th>
                <th className="px-4 py-3">Cargo</th>
                <th className="px-4 py-3">Área</th>
                <th className="px-4 py-3">Salário</th>
                <th className="px-4 py-3">Lançamentos</th>
                <th className="px-4 py-3">Jornada</th>
                <th className="px-4 py-3">Hora (salário)</th>
                <th className="px-4 py-3">Dia (com lançamentos)</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-t border-line-subtle">
                  <td className="px-4 py-3 font-medium text-ink">
                    {item.name}
                    {!item.active ? <span className="ml-2 text-xs text-faint">inativo</span> : null}
                  </td>
                  <td className="px-4 py-3 text-muted">{item.role || "—"}</td>
                  <td className="px-4 py-3 text-muted">{AREA_LABEL[item.area]}</td>
                  <td className="px-4 py-3 tabular-nums text-ink">{money(item.salary)}</td>
                  <td className="px-4 py-3 text-xs text-muted">{entriesLabel(item.entries)}</td>
                  <td className="px-4 py-3 text-xs text-muted">
                    {item.summary.weeklyDays} dias · {amount(item.summary.weeklyHours)} h/semana
                  </td>
                  <td className="px-4 py-3 font-medium tabular-nums text-ink">{money(item.summary.hourlyCost)}</td>
                  <td className="px-4 py-3 font-medium tabular-nums text-ink">{money(item.summary.dailyCost)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        className="rounded-lg p-2 text-muted hover:bg-hover hover:text-ink"
                        title="Editar"
                        onClick={() => openEdit(item)}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                        title="Excluir"
                        onClick={() => void removeCost(item)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Jornada padrão"
        subtitle="Usada como ponto de partida ao lançar o custo de um colaborador."
        wide
        footer={
          <>
            <Button variant="secondary" onClick={() => setSettingsOpen(false)}>
              Cancelar
            </Button>
            <Button disabled={saving} onClick={() => void saveSettings()}>
              {saving ? "Salvando..." : "Salvar jornada"}
            </Button>
          </>
        }
      >
        <ScheduleGrid days={settingsDraft} onChange={setSettingsDraft} />
      </Modal>

      <Modal
        open={editor !== null}
        onClose={() => setEditor(null)}
        title={editing ? "Editar custo" : "Lançar custo"}
        wide
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditor(null)}>
              Cancelar
            </Button>
            <Button disabled={saving} onClick={() => void saveCost()}>
              {saving ? "Salvando..." : "Salvar"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {editing ? (
            <div>
              <p className="text-sm font-semibold text-ink">{editing.name}</p>
              <p className="text-xs text-muted">
                {editing.role || "Sem cargo"} · {AREA_LABEL[editing.area]}
              </p>
            </div>
          ) : (
            <Field label="Colaborador" required>
              <Select
                value={draft.collaboratorId}
                onChange={(event) => setDraft({ ...draft, collaboratorId: event.target.value })}
              >
                <option value="">Selecione</option>
                {availableCollaborators.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                    {person.role ? ` · ${person.role}` : ""}
                    {person.active ? "" : " (inativo)"}
                  </option>
                ))}
              </Select>
            </Field>
          )}

          <Field label="Salário mensal" required>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">
                R$
              </span>
              <TextInput
                className="pl-10"
                inputMode="decimal"
                value={draft.salary}
                placeholder="0,00"
                onChange={(event) => setDraft({ ...draft, salary: event.target.value })}
                onBlur={() => {
                  const value = parseBRL(draft.salary);
                  setDraft((current) => ({
                    ...current,
                    salary: value > 0 ? formatBRL(value) : "",
                  }));
                }}
              />
            </div>
          </Field>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-navy">Lançamentos</p>
              {draft.entries.length < ALLOWANCE_TYPES.length ? (
                <Button type="button" variant="secondary" onClick={() => setEntryOpen((open) => !open)}>
                  <Plus className="h-4 w-4" />
                  Lançamentos
                </Button>
              ) : null}
            </div>
            {entryOpen ? (
              <div className="grid gap-2 rounded-xl border border-line bg-surface-2 p-3 sm:grid-cols-[1fr_1fr_auto]">
                <Select value={entryType} onChange={(event) => setEntryType(event.target.value as AllowanceType | "")}>
                  <option value="">Selecione</option>
                  {ALLOWANCE_TYPES.filter((item) => !draft.entries.some((entry) => entry.type === item.id)).map(
                    (item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ),
                  )}
                </Select>
                <TextInput
                  inputMode="decimal"
                  value={entryAmount}
                  placeholder="Valor mensal"
                  onChange={(event) => setEntryAmount(event.target.value)}
                />
                <Button type="button" onClick={addEntry}>
                  Adicionar
                </Button>
              </div>
            ) : null}
            {draft.entries.length ? (
              <ul className="space-y-2">
                {draft.entries.map((entry) => (
                  <li
                    key={entry.type}
                    className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm"
                  >
                    <span className="text-ink">
                      {allowanceLabel(entry.type)} · {money(entry.amount)}
                    </span>
                    <button
                      type="button"
                      className="rounded p-1 text-muted hover:text-red-600"
                      title="Remover lançamento"
                      onClick={() =>
                        setDraft((current) => ({
                          ...current,
                          entries: current.entries.filter((item) => item.type !== entry.type),
                        }))
                      }
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-faint">Nenhum lançamento. Transporte e refeição são opcionais.</p>
            )}
          </div>

          <ScheduleGrid days={draft.days} onChange={(days) => setDraft({ ...draft, days })} />

          <div className="space-y-3">
            <div className="rounded-xl border border-line p-3">
              <p className="text-sm font-semibold text-navy">Salário</p>
              <p className="mt-1 text-xs text-faint">
                {preview.weeklyDays === 5
                  ? "De segunda a sexta, o mês conta 22 dias."
                  : `Esta jornada tem ${preview.weeklyDays} dias por semana, então o mês conta ${amount(preview.monthlyDays)} dias.`}{" "}
                São {amount(preview.monthlyHours)} horas nesse período.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-muted">Por hora</p>
                  <p className="text-lg font-semibold tabular-nums text-navy">{money(preview.salaryHourly)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted">Por dia</p>
                  <p className="text-lg font-semibold tabular-nums text-navy">{money(preview.salaryDaily)}</p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-line p-3">
              <p className="text-sm font-semibold text-navy">Transporte e refeição</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-muted">Transporte por dia</p>
                  <p className="text-lg font-semibold tabular-nums text-navy">{money(preview.transportDaily)}</p>
                  <p className="text-xs text-faint">{money(preview.transportMonthly)} no mês</p>
                </div>
                <div>
                  <p className="text-xs text-muted">Refeição por dia</p>
                  <p className="text-lg font-semibold tabular-nums text-navy">{money(preview.mealDaily)}</p>
                  <p className="text-xs text-faint">{money(preview.mealMonthly)} no mês</p>
                </div>
              </div>
            </div>

            <div className="grid gap-3 rounded-xl border border-line bg-surface-2 p-3 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted">Resumo · custo por hora</p>
                <p className="text-lg font-semibold tabular-nums text-navy">{money(preview.hourlyCost)}</p>
                <p className="text-xs text-faint">Somente o salário</p>
              </div>
              <div>
                <p className="text-xs text-muted">Resumo · custo por dia</p>
                <p className="text-lg font-semibold tabular-nums text-navy">{money(preview.dailyCost)}</p>
                <p className="text-xs text-faint">Salário, transporte e refeição</p>
              </div>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
