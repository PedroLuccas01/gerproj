import type { Project, Task } from "../types";
import { addDaysIso, diffDays, formatBr, todayIso } from "./dates";

export type AppNotification = {
  id: string;
  title: string;
  description: string;
  href: string;
  tone: "info" | "warning" | "danger";
  notificationId?: string;
};

export type PendingAccount = {
  id: string;
  name: string;
  email: string;
  status: "pending" | "active" | "rejected";
};

function taskDueDate(task: Task) {
  if (task.endDate) return task.endDate;
  if (task.startDate) return addDaysIso(task.startDate, Math.max(1, task.durationDays || 1));
  return null;
}

export function buildLocalNotifications(input: {
  isManagement: boolean;
  collaboratorId: string | null;
  projects: Project[];
  tasks: Task[];
  pendingUsers: PendingAccount[];
}): AppNotification[] {
  const today = todayIso();
  const soonLimit = addDaysIso(today, 7);
  const items: AppNotification[] = [];
  const projectById = new Map(input.projects.map((project) => [project.id, project]));

  if (input.isManagement) {
    for (const user of input.pendingUsers.filter((item) => item.status === "pending")) {
      items.push({
        id: `pending:${user.id}`,
        title: "Liberacao de acesso",
        description: `${user.name} cadastrou e aguarda aprovacao.`,
        href: "/colaboradores",
        tone: "danger",
      });
    }
  }

  for (const task of input.tasks) {
    if (task.completed) continue;
    const project = projectById.get(task.projectId);
    if (!project || project.status === "cancelado") continue;
    if (!input.isManagement) {
      if (!input.collaboratorId || !task.assigneeIds.includes(input.collaboratorId)) continue;
    }
    const due = taskDueDate(task);
    if (!due) continue;

    if (due < today) {
      const days = Math.max(1, diffDays(due, today));
      items.push({
        id: `overdue:${task.id}`,
        title: "Atividade atrasada",
        description: `${task.name} | ${project.name} | ${days} dia(s) de atraso.`,
        href: `/projetos/${project.id}`,
        tone: "danger",
      });
      continue;
    }

    if (due <= soonLimit && project.status !== "concluido") {
      const days = diffDays(today, due);
      const when =
        days === 0 ? "vence hoje" : days === 1 ? "vence amanha" : `vence em ${days} dias (${formatBr(due)})`;
      items.push({
        id: `soon:${task.id}`,
        title: "Prazo proximo",
        description: `${task.name} | ${project.name} | ${when}.`,
        href: `/projetos/${project.id}`,
        tone: "warning",
      });
    }
  }

  const rank = { danger: 0, warning: 1, info: 2 };
  return items.sort((a, b) => rank[a.tone] - rank[b.tone] || a.title.localeCompare(b.title));
}

export function mergeNotifications(local: AppNotification[], history: AppNotification[]) {
  return [...history, ...local];
}
