"use client";

import { CalendarDays, CheckCircle2, FolderKanban, Paperclip } from "lucide-react";
import { useMemo, useState } from "react";
import { ProjectCommentsDrawer } from "@/components/ProjectCommentsDrawer";
import { Button, Field, Select, cn } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { PHASE_LABEL } from "@/lib/constants";
import { formatBr, todayIso } from "@/lib/dates";
import { useFeedback } from "@/lib/feedback";
import {
  SITUATION_LABEL,
  buildMyActivities,
  filterMyActivities,
  periodOptions,
  projectDistribution,
  summarizeMyActivities,
  type ActivityPeriodFilter,
  type ActivitySituation,
  type ActivitySituationFilter,
  type MyActivityItem,
  type ProjectDistributionItem,
} from "@/lib/my-activities";
import { isAllocatedToProject } from "@/lib/access-shared";
import { useStore } from "@/lib/store";
import type { Project, Task } from "@/lib/types";

const SITUATION_BADGE: Record<ActivitySituation, string> = {
  atrasada: "bg-red-50 text-red-700 ring-red-100 dark:bg-red-950/50 dark:text-red-300 dark:ring-red-900",
  concluida: "bg-emerald-50 text-emerald-700 ring-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-900",
  programada: "bg-amber-50 text-amber-700 ring-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900",
  adiantada: "bg-sky-50 text-sky-700 ring-sky-100 dark:bg-sky-950/50 dark:text-sky-300 dark:ring-sky-900",
};

export function MyActivitiesPage() {
  const { state, setTaskProgress } = useStore();
  const { user } = useAuth();
  const { notify } = useFeedback();
  const today = todayIso();
  const [period, setPeriod] = useState<ActivityPeriodFilter>("all");
  const [situation, setSituation] = useState<ActivitySituationFilter>("all");
  const [projectId, setProjectId] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<{ project: Project; task: Task } | null>(null);

  const collaboratorId = user?.collaboratorId ?? null;
  const isManagement = Boolean(user?.isManagement);

  const allMine = useMemo(
    () => buildMyActivities(state.tasks, state.projects, collaboratorId, today),
    [state.tasks, state.projects, collaboratorId, today],
  );

  const projects = useMemo(() => {
    const ids = new Set(allMine.map((item) => item.project.id));
    return state.projects
      .filter((project) => ids.has(project.id))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [allMine, state.projects]);

  const filtered = useMemo(
    () => filterMyActivities(allMine, { period, situation, projectId }, today),
    [allMine, period, situation, projectId, today],
  );

  const summary = useMemo(() => summarizeMyActivities(filtered), [filtered]);
  const byProject = useMemo(() => projectDistribution(filtered), [filtered]);

  async function finalize(item: MyActivityItem) {
    if (item.hasChildren || item.situation === "concluida") return;
    setBusyId(item.task.id);
    try {
      await setTaskProgress(item.task.id, 100);
      notify({ type: "success", title: "Atividade finalizada" });
    } catch (error) {
      notify({
        type: "error",
        title: "Não foi possível finalizar",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setBusyId(null);
    }
  }

  if (!collaboratorId) {
    return (
      <div className="page-shell">
        <h1 className="text-xl font-semibold text-navy sm:text-2xl">Minhas atividades</h1>
        <p className="mt-2 text-sm text-muted">
          Seu usuário não está vinculado a um colaborador. Peça para a gestão associar o mesmo e-mail no cadastro.
        </p>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <div>
        <h1 className="text-xl font-semibold text-navy sm:text-2xl">Minhas atividades</h1>
        <p className="mt-1 text-sm text-muted">Tarefas atribuídas a você em todos os projetos.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <MetricCard label="Total de atividades" value={String(summary.total)} />
        <MetricCard label="Programadas" value={String(summary.programada)} />
        <MetricCard label="Atrasadas" value={String(summary.atrasada)} tone="danger" />
        <MetricCard label="Adiantadas" value={String(summary.adiantada)} tone="info" />
        <MetricCard label="Conclusão" value={`${summary.completion}%`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4">
          <h2 className="text-sm font-semibold text-navy">Status das atividades</h2>
          <div className="mt-4 space-y-3">
            <StatusBar label="Concluídas" value={summary.concluida} total={summary.total} color="bg-emerald-500" />
            <StatusBar label="Programadas" value={summary.programada} total={summary.total} color="bg-amber-500" />
            <StatusBar label="Atrasadas" value={summary.atrasada} total={summary.total} color="bg-red-500" />
            <StatusBar label="Adiantadas" value={summary.adiantada} total={summary.total} color="bg-sky-500" />
          </div>
        </section>
        <section className="rounded-xl border border-line bg-surface p-4">
          <h2 className="text-sm font-semibold text-navy">Distribuição por projeto</h2>
          {byProject.length ? (
            <ProjectColumnChart items={byProject} />
          ) : (
            <p className="mt-4 text-sm text-muted">Nenhuma atividade para exibir.</p>
          )}
        </section>
      </div>

      <section className="rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-navy">Lista de atividades</h2>
            <p className="mt-0.5 text-sm text-muted">
              {filtered.length} tarefa{filtered.length === 1 ? "" : "s"} exibida{filtered.length === 1 ? "" : "s"}
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-3 lg:min-w-[560px]">
            <Field label="Período">
              <Select value={period} onChange={(event) => setPeriod(event.target.value as ActivityPeriodFilter)}>
                {periodOptions(today).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Situação">
              <Select
                value={situation}
                onChange={(event) => setSituation(event.target.value as ActivitySituationFilter)}
              >
                <option value="all">Todas as situações</option>
                <option value="programada">Programadas</option>
                <option value="atrasada">Atrasadas</option>
                <option value="adiantada">Adiantadas</option>
                <option value="concluida">Concluídas</option>
              </Select>
            </Field>
            <Field label="Projeto">
              <Select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
                <option value="">Todos os projetos</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {filtered.length ? (
            filtered.map((item) => (
              <ActivityCard
                key={item.task.id}
                item={item}
                busy={busyId === item.task.id}
                onFinalize={() => void finalize(item)}
                onOpenRequests={() => setDrawer({ project: item.project, task: item.task })}
              />
            ))
          ) : (
            <div className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
              Nenhuma atividade encontrada com esses filtros.
            </div>
          )}
        </div>
      </section>

      {drawer ? (
        <ProjectCommentsDrawer
          open
          mode="requests"
          project={drawer.project}
          collaborators={state.collaborators}
          canWrite={
            isManagement ||
            isAllocatedToProject(drawer.project, collaboratorId)
          }
          isManagement={isManagement}
          task={drawer.task}
          onClose={() => setDrawer(null)}
        />
      ) : null}
    </div>
  );
}

function MetricCard({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "danger" | "info";
}) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p
        className={cn(
          "mt-1 text-2xl font-semibold tabular-nums",
          tone === "danger" && "text-red-600 dark:text-red-400",
          tone === "info" && "text-sky-700 dark:text-sky-300",
          tone === "default" && "text-navy",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function StatusBar({
  label,
  value,
  total,
  color,
}: {
  label: string;
  value: number;
  total: number;
  color: string;
}) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-muted">{label}</span>
        <span className="tabular-nums text-ink">
          {value} · {pct}%
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2">
        <div className={cn("h-full rounded-full", color)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function ProjectColumnChart({ items }: { items: ProjectDistributionItem[] }) {
  const max = Math.max(1, ...items.map((item) => item.count));
  const tickStep = max <= 5 ? 1 : Math.ceil(max / 4);
  const ticks = Array.from({ length: Math.floor(max / tickStep) + 1 }, (_, index) => index * tickStep);
  if (ticks[ticks.length - 1] !== max) ticks.push(max);

  return (
    <div className="relative mt-4">
      <div className="flex gap-3">
        <div className="flex w-5 shrink-0 flex-col justify-between pb-8 text-right text-[10px] tabular-nums text-faint">
          {[...ticks].reverse().map((tick) => (
            <span key={tick}>{tick}</span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-44 border-b border-line">
            {ticks.map((tick) => (
              <div
                key={tick}
                className="pointer-events-none absolute inset-x-0 border-t border-dashed border-line-subtle"
                style={{ bottom: `${(tick / max) * 100}%` }}
              />
            ))}
            <div className="absolute inset-0 flex items-end gap-2 px-1 sm:gap-3">
              {items.map((item) => {
                const height = `${(item.count / max) * 100}%`;
                return (
                  <div
                    key={item.projectId}
                    className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                  >
                    <div
                      className={cn(
                        "group relative w-full max-w-12 rounded-t-md transition sm:max-w-14",
                        item.tone === "bad" ? "bg-red-500" : "bg-emerald-500",
                        "hover:ring-2 hover:ring-brand hover:ring-offset-2 hover:ring-offset-surface",
                      )}
                      style={{ height }}
                    >
                      <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-max max-w-[220px] -translate-x-1/2 rounded-lg border border-line bg-surface px-3 py-2 shadow-lg group-hover:block">
                        <p className="truncate text-xs font-semibold text-navy">{item.name}</p>
                        <p className="mt-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          Concluídas : {item.concluidas}
                        </p>
                        <p className="text-xs font-medium text-red-600 dark:text-red-400">
                          Atrasadas : {item.atrasadas}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="mt-2 flex gap-2 px-1 sm:gap-3">
            {items.map((item) => (
              <p
                key={item.projectId}
                className="min-w-0 flex-1 truncate text-center text-[10px] text-muted"
                title={item.name}
              >
                {item.name}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ActivityCard({
  item,
  busy,
  onFinalize,
  onOpenRequests,
}: {
  item: MyActivityItem;
  busy: boolean;
  onFinalize: () => void;
  onOpenRequests: () => void;
}) {
  const done = item.situation === "concluida";
  const period =
    item.startDate && item.endDate
      ? `${formatBr(item.startDate).replace(/(\d{2})\/(\d{2})\/(\d{4})/, "$1/$2/$3").replace(/\/20/, "/")} — ${formatBr(item.endDate).replace(/\/20/, "/")}`
      : "Sem data";
  const shortPeriod =
    item.startDate && item.endDate
      ? `${formatShort(item.startDate)} — ${formatShort(item.endDate)}`
      : "Sem data";

  return (
    <article className="overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
      <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", SITUATION_BADGE[item.situation])}>
              {SITUATION_LABEL[item.situation]}
            </span>
            {item.isSubtask ? (
              <span className="inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-inset ring-blue-100 dark:bg-blue-950/50 dark:text-blue-300 dark:ring-blue-900">
                Subtarefa
              </span>
            ) : null}
            <span className="text-[11px] font-medium text-muted">{PHASE_LABEL[item.task.phase]}</span>
          </div>
          <h3 className={cn("mt-2 text-base font-semibold text-navy", done && "text-faint line-through")}>
            {item.task.name}
          </h3>
          <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs uppercase tracking-wide text-muted">
            <FolderKanban className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {item.project.name}
              {item.parentName ? ` · ${item.parentName}` : ""}
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center sm:gap-5">
            <div>
              <p className="flex items-center gap-1 text-[11px] text-muted">
                <CalendarDays className="h-3.5 w-3.5" />
                Período
              </p>
              <p className="mt-0.5 text-sm font-medium tabular-nums text-ink" title={period}>
                {shortPeriod}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted">Progresso</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink">{item.progress}%</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" className="min-h-10" onClick={onOpenRequests}>
              <Paperclip className="h-4 w-4" />
              Anexos
            </Button>
            {done ? (
              <Button
                variant="secondary"
                className="min-h-10 border-emerald-200 text-emerald-700 dark:border-emerald-900 dark:text-emerald-300"
                disabled
              >
                <CheckCircle2 className="h-4 w-4" />
                Finalizada
              </Button>
            ) : (
              <Button
                className="min-h-10"
                disabled={busy || item.hasChildren}
                title={item.hasChildren ? "Finalize pelas subtarefas" : undefined}
                onClick={onFinalize}
              >
                <CheckCircle2 className="h-4 w-4" />
                {busy ? "Salvando..." : "Finalizar"}
              </Button>
            )}
          </div>
        </div>
      </div>
      <div className="h-1.5 bg-surface-2">
        <div
          className={cn("h-full transition-all", done ? "bg-emerald-500" : "bg-brand/70")}
          style={{ width: `${Math.max(item.progress, 0)}%` }}
        />
      </div>
    </article>
  );
}

function formatShort(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y.slice(2)}`;
}
