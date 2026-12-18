import { t } from "../i18n";
import type { ActivitySituation, Project, Task } from "../types";
import { diffDays, todayIso } from "./dates";

export type MyActivityItem = {
  task: Task;
  project: Project;
  situation: ActivitySituation;
  progress: number;
  hasChildren: boolean;
};

export const SITUATION_LABEL: Record<ActivitySituation, string> = {
  concluida: t.concluida,
  atrasada: t.atrasada,
  programada: t.programada,
  adiantada: t.adiantada,
};

function expectedProgress(startDate: string | null, endDate: string | null, today: string) {
  if (!startDate || !endDate) return 0;
  if (today < startDate) return 0;
  if (today > endDate) return 100;
  const total = Math.max(1, diffDays(startDate, endDate));
  const elapsed = Math.max(0, diffDays(startDate, today));
  return Math.min(100, Math.round((elapsed / total) * 100));
}

export function activitySituation(task: Task, today = todayIso()): ActivitySituation {
  const progress = Math.max(0, Math.min(100, task.progress ?? 0));
  if (task.completed || progress === 100) return "concluida";
  if (task.endDate && task.endDate < today) return "atrasada";
  const expected = expectedProgress(task.startDate, task.endDate, today);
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
  const parentsWithChildren = new Set(tasks.map((task) => task.parentId).filter(Boolean));

  return tasks
    .filter((task) => task.assigneeIds.includes(collaboratorId))
    .flatMap((task) => {
      const project = projectById.get(task.projectId);
      if (!project) return [];
      return [
        {
          task,
          project,
          situation: activitySituation(task, today),
          progress: Math.max(0, Math.min(100, task.progress ?? 0)),
          hasChildren: parentsWithChildren.has(task.id),
        },
      ];
    })
    .sort((a, b) => a.project.name.localeCompare(b.project.name, "pt-BR") || a.task.name.localeCompare(b.task.name, "pt-BR"));
}

export function isAllocatedToProject(project: Project, collaboratorId: string | null) {
  if (!collaboratorId) return false;
  return project.teamIds.includes(collaboratorId) || project.leaderId === collaboratorId;
}

export const STATUS_LABEL: Record<string, string> = {
  planejamento: "Planejamento",
  em_andamento: "Em andamento",
  concluido: "Conclu\u00eddo",
  cancelado: "Cancelado",
};
