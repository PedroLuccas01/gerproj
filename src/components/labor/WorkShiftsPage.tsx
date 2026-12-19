"use client";

import { ArrowLeft, MapPinOff, Printer, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button, Field, Select, TextInput } from "@/components/ui";
import { formatBRL } from "@/lib/format";
import { useStore } from "@/lib/store";
import {
  currentMonthValue,
  formatArrivalGap,
  formatDistance,
  formatShiftHours,
  formatShiftTime,
  formatShiftWhen,
  shiftEndReasonLabel,
} from "@/lib/work-shifts";

type ShiftRow = {
  id: string;
  collaboratorId: string;
  collaboratorName: string;
  projectId: string;
  projectName: string;
  startedAt: string;
  endedAt: string | null;
  arrivedAt: string | null;
  startedOutside: boolean;
  startDistance: number | null;
  exitedAt: string | null;
  autoEndAt: string | null;
  endReason: string | null;
  hours: number | null;
  hourlyRate: number | null;
  cost: number | null;
};

function ExitCell({ item }: { item: ShiftRow }) {
  if (!item.exitedAt) return <span className="text-muted">—</span>;
  return (
    <span className="flex flex-col">
      <span className="tabular-nums">Saiu às {formatShiftTime(item.exitedAt)}</span>
      {!item.endedAt && item.autoEndAt ? (
        <span className="text-xs text-muted">Encerra sozinha às {formatShiftWhen(item.autoEndAt)}</span>
      ) : null}
    </span>
  );
}

function EndCell({ item }: { item: ShiftRow }) {
  if (!item.endedAt) return <span>Em andamento</span>;
  const reason = shiftEndReasonLabel(item.endReason);
  return (
    <span className="flex flex-col">
      <span className="tabular-nums">{formatShiftWhen(item.endedAt)}</span>
      {reason ? <span className="text-xs text-amber-700 dark:text-amber-300">{reason}</span> : null}
    </span>
  );
}

function ArrivalCell({ item }: { item: ShiftRow }) {
  if (item.startedOutside) {
    const distance = formatDistance(item.startDistance);
    return (
      <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
        <MapPinOff className="h-3.5 w-3.5" />
        Fora da empresa{distance ? ` (${distance})` : ""}
      </span>
    );
  }
  if (!item.arrivedAt) return <span className="text-muted">—</span>;
  const gap = formatArrivalGap(item.arrivedAt, item.startedAt);
  return (
    <span className="flex flex-col">
      <span className="tabular-nums">Chegou às {formatShiftTime(item.arrivedAt)}</span>
      <span className="text-xs text-muted">
        Iniciou às {formatShiftTime(item.startedAt)}
        {gap ? ` · ${gap} depois` : ""}
      </span>
    </span>
  );
}

type ReportSheet = {
  items: ShiftRow[];
  hours: number;
  cost: number;
  missingRate: boolean;
  employeeName: string;
  projectName: string;
  monthLabel: string;
  periodLabel: string;
};

function money(value: number | null) {
  if (value == null) return "Sem salário no cadastro";
  return `R$ ${formatBRL(value)}`;
}

export function WorkShiftsPage() {
  const { state } = useStore();
  const [items, setItems] = useState<ShiftRow[] | null>(null);
  const [error, setError] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [collaboratorId, setCollaboratorId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [month, setMonth] = useState(currentMonthValue);
  const [report, setReport] = useState<ReportSheet | null>(null);
  const [reportError, setReportError] = useState("");
  const [loadingReport, setLoadingReport] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/work-shifts")
      .then(async (response) => {
        const data = (await response.json()) as { items?: ShiftRow[]; error?: string };
        if (!response.ok) throw new Error(data.error || "Não foi possível carregar as jornadas.");
        if (!cancelled) setItems(data.items ?? []);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Não foi possível carregar as jornadas.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const collaborators = useMemo(
    () =>
      state.collaborators
        .filter((item) => item.active)
        .map((item) => ({ id: item.id, name: item.name }))
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [state.collaborators],
  );
  const projects = useMemo(
    () => [...state.projects].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [state.projects],
  );
  const rows = items ?? [];

  async function generateReport() {
    setReportError("");
    setReport(null);
    if (!collaboratorId || !projectId || !month) {
      setReportError("Escolha o funcionário, o projeto e o mês.");
      return;
    }
    setLoadingReport(true);
    try {
      const params = new URLSearchParams({ collaboratorId, projectId, month });
      const response = await fetch(`/api/work-shifts?${params}`);
      const data = (await response.json()) as {
        items?: ShiftRow[];
        error?: string;
        monthLabel?: string;
        periodLabel?: string;
      };
      if (!response.ok) throw new Error(data.error || "Não foi possível gerar o relatório.");
      const finished = (data.items ?? []).filter((item) => item.endedAt);
      const hours = finished.reduce((sum, item) => sum + (item.hours ?? 0), 0);
      const cost = finished.reduce((sum, item) => sum + (item.cost ?? 0), 0);
      setReport({
        items: finished,
        hours,
        cost,
        missingRate: finished.length > 0 && finished.every((item) => item.cost == null),
        employeeName: collaborators.find((item) => item.id === collaboratorId)?.name ?? "—",
        projectName: projects.find((item) => item.id === projectId)?.name ?? "—",
        monthLabel: data.monthLabel ?? month,
        periodLabel: data.periodLabel ?? "",
      });
    } catch (err) {
      setReportError(err instanceof Error ? err.message : "Não foi possível gerar o relatório.");
    } finally {
      setLoadingReport(false);
    }
  }

  return (
    <div className="page-shell min-h-0 flex-1">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link href="/custos" className="mb-2 inline-flex items-center gap-1 text-sm text-muted hover:text-navy">
            <ArrowLeft className="h-4 w-4" />
            Custos
          </Link>
          <h1 className="text-xl font-semibold text-navy sm:text-2xl">Jornadas</h1>
        </div>
        <Button variant="secondary" className="w-full sm:w-auto" onClick={() => setReportOpen((open) => !open)}>
          Total de horas por funcionário e projeto
        </Button>
      </div>

      {reportOpen ? (
        <section className="rounded-xl border border-line bg-surface p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Funcionário" required>
              <Select value={collaboratorId} onChange={(event) => setCollaboratorId(event.target.value)}>
                <option value="">Selecione</option>
                {collaborators.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Projeto" required>
              <Select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
                <option value="">Selecione</option>
                {projects.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Mês" required>
              <TextInput type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
            </Field>
          </div>
          <div className="mt-3">
            <Button onClick={() => void generateReport()} disabled={loadingReport}>
              {loadingReport ? "Gerando..." : "Gerar relatório"}
            </Button>
          </div>
          {reportError ? <p className="mt-3 text-sm text-red-600 dark:text-red-400">{reportError}</p> : null}
        </section>
      ) : null}

      {report ? (
        <section id="work-shift-report" className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-surface text-ink">
          <div className="print-sheet-wrap flex min-h-0 flex-1 flex-col overflow-auto">
            <div className="print-hide sticky top-0 z-10 flex flex-wrap items-center justify-end gap-2 border-b border-line bg-surface px-4 py-3">
              <Button variant="secondary" onClick={() => setReport(null)}>
                <X className="h-4 w-4" />
                Fechar
              </Button>
              <Button onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Imprimir ou salvar PDF
              </Button>
            </div>
            <article className="print-sheet w-full flex-1 px-4 py-6 sm:px-6">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">Custos</p>
                  <h2 className="mt-1 text-2xl font-semibold text-navy">
                    Total de horas por funcionário e projeto
                  </h2>
                  <p className="mt-1 text-sm capitalize text-muted">{report.monthLabel}</p>
                  <p className="text-sm text-muted">{report.periodLabel}</p>
                  <dl className="mt-6 grid gap-3 border-y border-line py-4 sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-muted">Funcionário</dt>
                      <dd className="text-base font-semibold text-navy">{report.employeeName}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Projeto</dt>
                      <dd className="text-base font-semibold text-navy">{report.projectName}</dd>
                    </div>
                  </dl>
                  <div className="mt-6 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-line px-4 py-3">
                      <p className="text-xs text-muted">Total de horas no mês</p>
                      <p className="text-2xl font-semibold text-navy">{formatShiftHours(report.hours)}</p>
                    </div>
                    <div className="rounded-lg border border-line px-4 py-3">
                      <p className="text-xs text-muted">Valor</p>
                      <p className="text-2xl font-semibold text-navy">{money(report.missingRate ? null : report.cost)}</p>
                    </div>
                  </div>
                  {report.items.length ? (
                    <table className="mt-6 w-full text-left text-sm">
                      <thead className="border-b border-line text-xs text-muted">
                        <tr>
                          <th className="py-2 pr-3 font-medium">Chegada</th>
                          <th className="py-2 pr-3 font-medium">Início</th>
                          <th className="py-2 pr-3 font-medium">Saída do local</th>
                          <th className="py-2 pr-3 font-medium">Fim</th>
                          <th className="py-2 pr-3 font-medium">Horas</th>
                          <th className="py-2 font-medium">Valor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.items.map((item) => (
                          <tr key={item.id} className="border-b border-line-subtle">
                            <td className="py-2 pr-3">
                              <ArrivalCell item={item} />
                            </td>
                            <td className="py-2 pr-3 tabular-nums">{formatShiftWhen(item.startedAt)}</td>
                            <td className="py-2 pr-3">
                              <ExitCell item={item} />
                            </td>
                            <td className="py-2 pr-3">
                              <EndCell item={item} />
                            </td>
                            <td className="py-2 pr-3 tabular-nums">{formatShiftHours(item.hours)}</td>
                            <td className="py-2">{money(item.cost)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="mt-6 text-sm text-muted">Nenhuma jornada finalizada neste mês.</p>
                  )}
            </article>
          </div>
        </section>
      ) : items === null && !error ? (
        <p className="text-sm text-muted">Carregando jornadas...</p>
      ) : error ? (
        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
      ) : !rows.length ? (
        <div className="rounded-xl border border-dashed border-line px-4 py-10 text-center">
          <p className="text-sm text-muted">Nenhuma jornada registrada ainda.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface scrollbar-minimal">
          <table className="min-w-[1200px] w-full text-left text-sm">
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Nome</th>
                <th className="px-4 py-3 font-medium">Chegada no local</th>
                <th className="px-4 py-3 font-medium">Início</th>
                <th className="px-4 py-3 font-medium">Saída do local</th>
                <th className="px-4 py-3 font-medium">Fim</th>
                <th className="px-4 py-3 font-medium">Projeto</th>
                <th className="px-4 py-3 font-medium">Horas</th>
                <th className="px-4 py-3 font-medium">Custo</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => (
                <tr key={item.id} className="border-t border-line-subtle">
                  <td className="px-4 py-3 font-medium text-navy">{item.collaboratorName}</td>
                  <td className="px-4 py-3">
                    <ArrivalCell item={item} />
                  </td>
                  <td className="px-4 py-3 tabular-nums">{formatShiftWhen(item.startedAt)}</td>
                  <td className="px-4 py-3">
                    <ExitCell item={item} />
                  </td>
                  <td className="px-4 py-3">
                    <EndCell item={item} />
                  </td>
                  <td className="px-4 py-3">{item.projectName}</td>
                  <td className="px-4 py-3 tabular-nums">{formatShiftHours(item.hours)}</td>
                  <td className="px-4 py-3">{item.endedAt ? money(item.cost) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
