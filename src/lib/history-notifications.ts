import type { HistoryNotificationReason } from "@prisma/client";
import { getInternalCollaboratorId } from "@/lib/internal-collaborator";
import { prisma } from "@/lib/prisma";
import { sendPushToCollaborators } from "@/lib/push-notifications";
import { assigneeIds, TASK_ASSIGNEE_INCLUDE } from "@/lib/task-assignees";

const REASON_RANK: Record<HistoryNotificationReason, number> = {
  mention: 0,
  assignee: 1,
  team: 2,
};

function pickReason(
  current: HistoryNotificationReason | undefined,
  next: HistoryNotificationReason,
): HistoryNotificationReason {
  if (!current) return next;
  return REASON_RANK[next] < REASON_RANK[current] ? next : current;
}

async function projectTeamIds(projectId: string) {
  const [project, internalId] = await Promise.all([
    prisma.project.findUnique({
      where: { id: projectId },
      select: {
        leaderId: true,
        team: { select: { collaboratorId: true } },
      },
    }),
    getInternalCollaboratorId(),
  ]);
  if (!project) return [];
  const ids = new Set<string>();
  if (project.leaderId && project.leaderId !== internalId) ids.add(project.leaderId);
  for (const member of project.team) {
    if (member.collaboratorId !== internalId) ids.add(member.collaboratorId);
  }
  return [...ids];
}

async function buildRecipientReasons(input: {
  projectId: string;
  taskId: string | null;
  mentionIds: string[];
  authorCollaboratorId: string | null;
}) {
  const recipients = new Map<string, HistoryNotificationReason>();

  for (const collaboratorId of input.mentionIds) {
    if (collaboratorId === input.authorCollaboratorId) continue;
    recipients.set(
      collaboratorId,
      pickReason(recipients.get(collaboratorId), "mention"),
    );
  }

  if (input.taskId) {
    const [task, internalId] = await Promise.all([
      prisma.task.findUnique({
        where: { id: input.taskId },
        include: TASK_ASSIGNEE_INCLUDE,
      }),
      getInternalCollaboratorId(),
    ]);
    for (const collaboratorId of assigneeIds(task ?? {})) {
      if (collaboratorId === input.authorCollaboratorId || collaboratorId === internalId) continue;
      recipients.set(
        collaboratorId,
        pickReason(recipients.get(collaboratorId), "assignee"),
      );
    }
  } else {
    for (const collaboratorId of await projectTeamIds(input.projectId)) {
      if (collaboratorId === input.authorCollaboratorId) continue;
      recipients.set(
        collaboratorId,
        pickReason(recipients.get(collaboratorId), "team"),
      );
    }
  }

  return recipients;
}

export async function collaboratorIdForEmail(email: string) {
  const row = await prisma.collaborator.findFirst({
    where: { email: email.trim().toLowerCase(), active: true },
    select: { id: true },
  });
  return row?.id ?? null;
}

export async function createHistoryNotifications(input: {
  entryId: string;
  projectId: string;
  taskId: string | null;
  mentionIds: string[];
  authorEmail: string;
}) {
  const authorCollaboratorId = await collaboratorIdForEmail(input.authorEmail);
  const recipients = await buildRecipientReasons({
    projectId: input.projectId,
    taskId: input.taskId,
    mentionIds: input.mentionIds,
    authorCollaboratorId,
  });
  if (!recipients.size) return;

  await prisma.projectHistoryNotification.createMany({
    data: [...recipients.entries()].map(([collaboratorId, reason]) => ({
      entryId: input.entryId,
      collaboratorId,
      reason,
    })),
    skipDuplicates: true,
  });

  void pushHistoryAlerts({
    entryId: input.entryId,
    recipientReasons: recipients,
  });
}

export async function notifyNewMentions(input: {
  entryId: string;
  projectId: string;
  taskId: string | null;
  previousMentionIds: string[];
  nextMentionIds: string[];
  authorEmail: string;
}) {
  const added = input.nextMentionIds.filter((id) => !input.previousMentionIds.includes(id));
  if (!added.length) return;

  const authorCollaboratorId = await collaboratorIdForEmail(input.authorEmail);
  const recipients = new Map<string, HistoryNotificationReason>();
  for (const collaboratorId of added) {
    if (collaboratorId === authorCollaboratorId) continue;
    recipients.set(collaboratorId, "mention");
    await prisma.projectHistoryNotification.upsert({
      where: {
        entryId_collaboratorId: {
          entryId: input.entryId,
          collaboratorId,
        },
      },
      update: { reason: "mention", readAt: null },
      create: {
        entryId: input.entryId,
        collaboratorId,
        reason: "mention",
      },
    });
  }

  if (recipients.size) {
    void pushHistoryAlerts({
      entryId: input.entryId,
      recipientReasons: recipients,
    });
  }
}

async function pushHistoryAlerts(input: {
  entryId: string;
  recipientReasons: Map<string, HistoryNotificationReason>;
}) {
  try {
    const entry = await prisma.projectHistoryEntry.findUnique({
      where: { id: input.entryId },
      include: {
        project: { select: { id: true, name: true } },
        task: { select: { id: true, seq: true, name: true } },
      },
    });
    if (!entry) return;

    const byReason = new Map<HistoryNotificationReason, string[]>();
    for (const [collaboratorId, reason] of input.recipientReasons.entries()) {
      const list = byReason.get(reason) ?? [];
      list.push(collaboratorId);
      byReason.set(reason, list);
    }

    for (const [reason, collaboratorIds] of byReason.entries()) {
      const copy = historyNotificationCopy({
        reason,
        taskId: entry.taskId,
        taskSeq: entry.task?.seq ?? null,
        taskName: entry.task?.name ?? null,
        projectName: entry.project.name,
        authorName: entry.authorName,
      });
      await sendPushToCollaborators({
        collaboratorIds,
        title: copy.title,
        body: copy.description,
        data: {
          href: historyNotificationHref(entry.project.id, entry.taskId),
          kind: "alert",
          projectId: entry.project.id,
          taskId: entry.taskId,
        },
      });
    }
  } catch (error) {
    console.error("[push] history alert failed", error);
  }
}

export function historyNotificationHref(projectId: string, taskId: string | null) {
  if (taskId) return `/projetos/${projectId}/cronograma?solicitacao=${taskId}`;
  return `/projetos/${projectId}/cronograma?comentarios=1`;
}

export function historyNotificationCopy(input: {
  reason: HistoryNotificationReason;
  taskId: string | null;
  taskSeq: number | null;
  taskName: string | null;
  projectName: string;
  authorName: string;
}) {
  const taskLabel =
    input.taskSeq != null && input.taskName
      ? `#${input.taskSeq} ${input.taskName}`
      : input.taskName;

  if (input.reason === "mention") {
    return {
      title: input.taskId ? "Menção em solicitação" : "Menção em comentário",
      description: `${input.authorName} mencionou você · ${taskLabel ? `${taskLabel} · ` : ""}${input.projectName}`,
      tone: "info" as const,
    };
  }

  if (input.taskId) {
    return {
      title: "Nova solicitação na atividade",
      description: `${input.authorName} · ${taskLabel ?? "Atividade"} · ${input.projectName}`,
      tone: "info" as const,
    };
  }

  return {
    title: "Novo comentário no projeto",
    description: `${input.authorName} · ${input.projectName}`,
    tone: "info" as const,
  };
}
