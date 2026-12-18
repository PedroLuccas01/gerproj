import type { Collaborator, Project, Task } from "../types";
import { addDaysIso, eachWeek, startOfWeek, todayIso, weekEnd } from "./dates";

export const CONFLICT_FRENTES = 3;
export const WATCH_FRENTES = 2;

type TaskWindow = { start: string; end: string };

function taskWindow(task: Task): TaskWindow | null {
  if (task.startDate && task.endDate) {
    return task.startDate <= task.endDate
      ? { start: task.startDate, end: task.endDate }
      : { start: task.endDate, end: task.startDate };
  }
  if (task.startDate) {
    return {
      start: task.startDate,
      end: addDaysIso(task.startDate, Math.max(1, task.durationDays) - 1),
    };
  }
  if (task.endDate) {
    return {
      start: addDaysIso(task.endDate, -(Math.max(1, task.durationDays) - 1)),
      end: task.endDate,
    };
  }
  return null;
}

function rangesOverlap(a: TaskWindow, b: TaskWindow) {
  return a.start <= b.end && b.start <= a.end;
}

export type PersonLoad = {
  collaborator: Collaborator;
  thisWeekFrentes: number;
  maxFrentes: number;
  thisWeekProjects: { projectId: string; taskCount: number }[];
};

export function buildWorkload(input: {
  collaborators: Collaborator[];
  projects: Project[];
  tasks: Task[];
  today?: string;
}): PersonLoad[] {
  const today = input.today ?? todayIso();
  const thisWeek = startOfWeek(today);
  const weeks = eachWeek(addDaysIso(thisWeek, -7), 8);
  const projectById = new Map(input.projects.map((project) => [project.id, project]));
  const active = new Set(["planejamento", "em_andamento"]);

  return input.collaborators
    .filter((person) => person.active !== false)
    .map((collaborator) => {
      const assigned = input.tasks.filter(
        (task) =>
          task.assigneeIds.includes(collaborator.id) &&
          !task.completed &&
          active.has(projectById.get(task.projectId)?.status ?? ""),
      );
      const dated = assigned
        .map((task) => {
          const window = taskWindow(task);
          return window ? { task, window } : null;
        })
        .filter((item): item is { task: Task; window: TaskWindow } => item !== null);

      const weekCounts = weeks.map((weekStart) => {
        const span = { start: weekStart, end: weekEnd(weekStart) };
        const counts = new Map<string, number>();
        for (const item of dated) {
          if (!rangesOverlap(item.window, span)) continue;
          counts.set(item.task.projectId, (counts.get(item.task.projectId) ?? 0) + 1);
        }
        return {
          weekStart,
          frentes: [...counts.entries()].map(([projectId, taskCount]) => ({ projectId, taskCount })),
        };
      });

      const thisWeekProjects =
        weekCounts.find((week) => week.weekStart === thisWeek)?.frentes ?? [];
      const maxFrentes = weekCounts.reduce((max, week) => Math.max(max, week.frentes.length), 0);

      return {
        collaborator,
        thisWeekFrentes: thisWeekProjects.length,
        maxFrentes,
        thisWeekProjects,
      };
    })
    .filter((person) => person.maxFrentes > 0 || person.thisWeekFrentes > 0)
    .sort((a, b) => b.thisWeekFrentes - a.thisWeekFrentes || b.maxFrentes - a.maxFrentes);
}
