import { diffDays, todayIso } from "@/lib/dates";
import { taskProgressOf } from "@/lib/task-complete";
import { normalizeTaskSchedule } from "@/lib/task-schedule";
import type { Project, Task } from "@/lib/types";

export type ActivitySituation = "concluida" | "atrasada" | "programada" | "adiantada";

export type ActivityPeriodFilter = "all" | "current" | "previous" | string;
export type ActivitySituationFilter = "all" | ActivitySituation;

export type MyActivityItem = {
  task: Task;
  project: Project;
  parentName: string | null;
  situation: ActivitySituation;
  progress: number;
  startDate: string | null;
  endDate: string | null;
  durationDays: number;
  isSubtask: boolean;
  hasChildren: boolean;
};

export const SITUATION_LABEL: Record<ActivitySituation, string> = {
  concluida: "Concluída",
  atrasada: "Atrasada",
  programada: "Programada",
  adiantada: "Adiantada",
};

export function expectedScheduleProgress(startDate: string | null, endDate: string | null, today = todayIso()) {
  if (!startDate || !endDate) return 0;
  if (today < startDate) return 0;
  if (today > endDate) return 100;
  const total = Math.max(1, diffDays(startDate, endDate));
  const elapsed = Math.max(0, diffDays(startDate, today));
  return Math.min(100, Math.round((elapsed / total) * 100));
}

export function activitySituation(task: Task, today = todayIso()): ActivitySituation {
  const progress = taskProgressOf(task);
  if (task.completed || progress === 100) return "concluida";
  const schedule = normalizeTaskSchedule(task);
  if (schedule.endDate && schedule.endDate < today) return "atrasada";
  const expected = expectedScheduleProgress(schedule.startDate, schedule.endDate, today);
  if (progress > expected + 10) return "adiantada";
  return "programada";
}

export function buildMyActivities(
  tasks: Task[],
  projects: Project[],
  collaboratorId: string | null,
  today = todayIso(),
): MyActivityItem[] {
  if (!collaboratorId) return [];
  const projectById = new Map(projects.map((project) => [project.id, project]));
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const parentsWithChildren = new Set(tasks.map((task) => task.parentId).filter(Boolean));

  return tasks
    .filter((task) => task.assigneeIds.includes(collaboratorId))
    .flatMap((task) => {
      const project = projectById.get(task.projectId);
      if (!project) return [];
      const schedule = normalizeTaskSchedule(task);
      return [
        {
          task,
          project,
          parentName: task.parentId ? taskById.get(task.parentId)?.name ?? null : null,
          situation: activitySituation(task, today),
          progress: taskProgressOf(task),
          startDate: schedule.startDate,
          endDate: schedule.endDate,
          durationDays: schedule.durationDays,
          isSubtask: Boolean(task.parentId),
          hasChildren: parentsWithChildren.has(task.id),
        },
      ];
    })
    .sort((a, b) => {
      const rank = { atrasada: 0, adiantada: 1, programada: 2, concluida: 3 } as const;
      const byStatus = rank[a.situation] - rank[b.situation];
      if (byStatus !== 0) return byStatus;
      const aEnd = a.endDate ?? "9999-12-31";
      const bEnd = b.endDate ?? "9999-12-31";
      if (aEnd !== bEnd) return aEnd.localeCompare(bEnd);
      return a.task.name.localeCompare(b.task.name, "pt-BR");
    });
}

export function periodBounds(period: ActivityPeriodFilter, today = todayIso()) {
  if (period === "all") return null;
  if (period === "current") {
    const month = today.slice(0, 7);
    return { start: `${month}-01`, end: monthEnd(month) };
  }
  if (period === "previous") {
    const [year, month] = today.slice(0, 7).split("-").map(Number);
    const previous = new Date(year, month - 2, 1);
    const key = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, "0")}`;
    return { start: `${key}-01`, end: monthEnd(key) };
  }
  if (/^\d{4}-\d{2}$/.test(period)) {
    return { start: `${period}-01`, end: monthEnd(period) };
  }
  return null;
}

function monthEnd(month: string) {
  const [year, mon] = month.split("-").map(Number);
  const last = new Date(year, mon, 0).getDate();
  return `${month}-${String(last).padStart(2, "0")}`;
}

export function overlapsPeriod(item: MyActivityItem, period: ActivityPeriodFilter, today = todayIso()) {
  const bounds = periodBounds(period, today);
  if (!bounds) return true;
  const start = item.startDate ?? item.endDate;
  const end = item.endDate ?? item.startDate;
  if (!start || !end) return false;
  return start <= bounds.end && end >= bounds.start;
}

export function filterMyActivities(
  items: MyActivityItem[],
  filters: {
    period: ActivityPeriodFilter;
    situation: ActivitySituationFilter;
    projectId: string;
  },
  today = todayIso(),
) {
  return items.filter((item) => {
    if (filters.projectId && item.project.id !== filters.projectId) return false;
    if (filters.situation !== "all" && item.situation !== filters.situation) return false;
    return overlapsPeriod(item, filters.period, today);
  });
}

export function summarizeMyActivities(items: MyActivityItem[]) {
  const total = items.length;
  const concluida = items.filter((item) => item.situation === "concluida").length;
  const programada = items.filter((item) => item.situation === "programada").length;
  const atrasada = items.filter((item) => item.situation === "atrasada").length;
  const adiantada = items.filter((item) => item.situation === "adiantada").length;
  const completion = total ? Math.round((concluida / total) * 100) : 0;
  return { total, concluida, programada, atrasada, adiantada, completion };
}

export type ProjectDistributionItem = {
  projectId: string;
  name: string;
  count: number;
  concluidas: number;
  atrasadas: number;
  tone: "good" | "bad";
};

export function projectDistribution(items: MyActivityItem[]): ProjectDistributionItem[] {
  const map = new Map<string, ProjectDistributionItem>();
  for (const item of items) {
    const current = map.get(item.project.id) ?? {
      projectId: item.project.id,
      name: item.project.name,
      count: 0,
      concluidas: 0,
      atrasadas: 0,
      tone: "good" as const,
    };
    current.count += 1;
    if (item.situation === "concluida") current.concluidas += 1;
    if (item.situation === "atrasada") current.atrasadas += 1;
    current.tone = current.atrasadas > current.concluidas ? "bad" : "good";
    map.set(item.project.id, current);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "pt-BR"));
}

export function periodOptions(today = todayIso()) {
  const options: { value: ActivityPeriodFilter; label: string }[] = [
    { value: "all", label: "Todos os períodos" },
    { value: "current", label: "Mês atual" },
    { value: "previous", label: "Mês anterior" },
  ];
  const [year, month] = today.slice(0, 7).split("-").map(Number);
  for (let offset = 0; offset < 6; offset += 1) {
    const date = new Date(year, month - 1 - offset, 1);
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    if (options.some((option) => option.value === value)) continue;
    const label = date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    options.push({ value, label: label.charAt(0).toUpperCase() + label.slice(1) });
  }
  return options;
}
