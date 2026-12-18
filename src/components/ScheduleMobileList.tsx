"use client";

import { ChevronDown, ChevronRight, MessageCircle } from "lucide-react";
import { useState } from "react";
import { PHASE_HEADER, PHASE_LABEL, PHASES, TASK_PROGRESS } from "@/lib/constants";
import { formatBr, todayIso } from "@/lib/dates";
import { isParentComplete, progressWithChildren, taskProgressOf } from "@/lib/task-complete";
import { normalizeTaskSchedule } from "@/lib/task-schedule";
import type { Task, TaskPhase } from "@/lib/types";
import { cn } from "./ui";

function childrenOf(tasks: Task[], id: string) {
  return tasks.filter((task) => task.parentId === id).sort((a, b) => a.order - b.order);
}

export function canUpdateTaskProgress(
  task: Task,
  hasChildren: boolean,
  readOnly: boolean,
  collaboratorId: string | null,
) {
  if (hasChildren) return false;
  if (!readOnly) return true;
  return Boolean(collaboratorId && task.assigneeIds.includes(collaboratorId));
}

export function ScheduleMobileList({
  tasks,
  people,
  readOnly,
  collaboratorId,
  requestCounts,
  onOpenTaskRequests,
  onProgress,
  onCreate,
}: {
  tasks: Task[];
  people: { id: string; name: string }[];
  readOnly: boolean;
  collaboratorId: string | null;
  requestCounts?: Record<string, number>;
  onOpenTaskRequests?: (task: Task) => void;
  onProgress: (taskId: string, progress: number) => void;
  onCreate?: (phase: TaskPhase) => void;
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const today = todayIso();
  const phases = PHASES.map((phase) => ({
    phase,
    roots: tasks.filter((task) => task.phase === phase && !task.parentId).sort((a, b) => a.order - b.order),
  })).filter((group) => group.roots.length > 0 || !readOnly);

  if (!phases.length) {
    return (
      <div className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted lg:hidden">
        Nenhuma atividade neste cronograma.
      </div>
    );
  }

  return (
    <div className="space-y-4 lg:hidden">
      {phases.map(({ phase, roots }) => (
        <section key={phase} className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className={`flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-semibold ${PHASE_HEADER[phase]}`}>
            <span>{PHASE_LABEL[phase]}</span>
            {onCreate ? (
              <button
                type="button"
                onClick={() => onCreate(phase)}
                className="rounded-md bg-surface/80 px-2 py-1 text-xs font-medium text-blue-700 dark:text-blue-300"
              >
                Nova tarefa
              </button>
            ) : null}
          </div>
          {roots.length === 0 ? (
            <p className="px-3 py-3 text-xs text-faint">Nenhuma tarefa nesta fase.</p>
          ) : (
            <div className="divide-y divide-line-subtle">
              {roots.map((root) => {
                const kids = childrenOf(tasks, root.id);
                const isCollapsed = collapsed[root.id] ?? false;
                return (
                  <div key={root.id}>
                    <MobileTaskCard
                      task={root}
                      people={people}
                      allTasks={tasks}
                      today={today}
                      hasChildren={kids.length > 0}
                      collapsed={isCollapsed}
                      nested={false}
                      readOnly={readOnly}
                      collaboratorId={collaboratorId}
                      requestCount={requestCounts?.[root.id] ?? 0}
                      onOpenRequests={onOpenTaskRequests ? () => onOpenTaskRequests(root) : undefined}
                      onProgress={(progress) => onProgress(root.id, progress)}
                      onToggle={() => setCollapsed((current) => ({ ...current, [root.id]: !isCollapsed }))}
                    />
                    {!isCollapsed
                      ? kids.map((child) => (
                          <MobileTaskCard
                            key={child.id}
                            task={child}
                            people={people}
                            allTasks={tasks}
                            today={today}
                            hasChildren={false}
                            collapsed={false}
                            nested
                            readOnly={readOnly}
                            collaboratorId={collaboratorId}
                            requestCount={requestCounts?.[child.id] ?? 0}
                            onOpenRequests={onOpenTaskRequests ? () => onOpenTaskRequests(child) : undefined}
                            onProgress={(progress) => onProgress(child.id, progress)}
                          />
                        ))
                      : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

function MobileTaskCard({
  task,
  people,
  allTasks,
  today,
  hasChildren,
  collapsed,
  nested,
  readOnly,
  collaboratorId,
  requestCount,
  onOpenRequests,
  onProgress,
  onToggle,
}: {
  task: Task;
  people: { id: string; name: string }[];
  allTasks: Task[];
  today: string;
  hasChildren: boolean;
  collapsed: boolean;
  nested: boolean;
  readOnly: boolean;
  collaboratorId: string | null;
  requestCount: number;
  onOpenRequests?: () => void;
  onProgress: (progress: number) => void;
  onToggle?: () => void;
}) {
  const progress = hasChildren ? progressWithChildren(task, allTasks) : taskProgressOf(task);
  const done = hasChildren ? isParentComplete(task, allTasks) : task.completed || progress === 100;
  const schedule = normalizeTaskSchedule(task);
  const late = Boolean(schedule.endDate && schedule.endDate < today && !done);
  const names = task.assigneeIds
    .map((id) => people.find((person) => person.id === id)?.name)
    .filter(Boolean)
    .join(", ");
  const canEdit = canUpdateTaskProgress(task, hasChildren, readOnly, collaboratorId);

  return (
    <article className={cn("px-3 py-3", nested && "bg-surface-2 pl-5")}>
      <div className="flex items-start gap-2">
        {hasChildren ? (
          <button type="button" onClick={onToggle} className="mt-0.5 shrink-0 rounded p-1 text-muted" aria-label="Mostrar subtarefas">
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className={cn("text-sm font-semibold leading-5", done ? "text-faint line-through" : "text-navy")}>
              {task.name}
            </h3>
            {onOpenRequests ? (
              <button
                type="button"
                onClick={onOpenRequests}
                className={cn(
                  "relative inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold",
                  requestCount > 0
                    ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                    : "bg-surface-2 text-muted",
                )}
                aria-label="Solicitações da atividade"
              >
                <MessageCircle className="h-4 w-4" />
                Coment.
                {requestCount > 0 ? (
                  <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold text-white">
                    {requestCount > 9 ? "9+" : requestCount}
                  </span>
                ) : null}
              </button>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-muted">
            {schedule.startDate && schedule.endDate
              ? `${formatBr(schedule.startDate)} – ${formatBr(schedule.endDate)} · ${schedule.durationDays} dias`
              : "Sem data"}
            {names ? ` · ${names}` : ""}
          </p>
          {late ? <p className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">Atrasada</p> : null}
        </div>
      </div>
      {canEdit ? (
        <div className="mt-3 grid grid-cols-5 gap-1.5">
          {TASK_PROGRESS.map((step) => (
            <button
              key={step}
              type="button"
              onClick={() => onProgress(step)}
              className={cn(
                "min-h-11 rounded-lg text-sm font-semibold tabular-nums",
                progress === step
                  ? "bg-brand text-white"
                  : "bg-surface-2 text-ink ring-1 ring-inset ring-line",
              )}
            >
              {step}%
            </button>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm font-medium text-muted">{progress}%{hasChildren ? " · calculado pelas subtarefas" : ""}</p>
      )}
    </article>
  );
}
