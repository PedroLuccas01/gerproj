import { NextResponse } from "next/server";
import { assertCanViewProject } from "@/lib/access";
import { recordAudit, taskChangeAudit, toAuditActor } from "@/lib/audit";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { todayIso } from "@/lib/dates";
import { mapTask, parseOptionalDate } from "@/lib/mappers";
import { prisma } from "@/lib/prisma";
import { requireAccess } from "@/lib/session";
import { applySetProgress, applyToggleComplete } from "@/lib/task-complete";
import { TASK_INCLUDE } from "@/lib/task-query";
import { syncProjectStatusFromSchedule } from "@/lib/sync-project-status";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    const access = await requireAccess();
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { progress?: number };
    const existing = await prisma.task.findUnique({
      where: { id },
      include: {
        project: { select: { name: true } },
        assignees: { select: { collaboratorId: true } },
        children: { select: { id: true }, take: 1 },
      },
    });
    if (!existing) return jsonError("Tarefa não encontrada.", 404);
    await assertCanViewProject(access, existing.projectId);
    const assigned = existing.assignees.some((row) => row.collaboratorId === access.collaboratorId);
    if (!access.isManagement && (!assigned || existing.children.length > 0)) {
      return jsonError("Você só pode atualizar o avanço das suas atividades.", 403);
    }

    const actor = toAuditActor(access);

    const rows = await prisma.task.findMany({
      where: { projectId: existing.projectId },
      include: TASK_INCLUDE,
    });
    const current = rows.map(mapTask);
    const next =
      typeof body.progress === "number"
        ? applySetProgress(current, id, body.progress, todayIso())
        : applyToggleComplete(current, id, todayIso());
    const changed = next.filter((task) => {
      const before = current.find((t) => t.id === task.id);
      return (
        !before ||
        before.completed !== task.completed ||
        before.completedAt !== task.completedAt ||
        before.progress !== task.progress
      );
    });

    if (changed.length) {
      await prisma.$transaction(
        changed.map((task) =>
          prisma.task.update({
            where: { id: task.id },
            data: {
              progress: task.progress,
              completed: task.completed,
              completedAt: parseOptionalDate(task.completedAt),
            },
          }),
        ),
      );

      const primaryBefore = current.find((task) => task.id === id);
      const primaryAfter = next.find((task) => task.id === id);
      if (primaryBefore && primaryAfter) {
        const audit = taskChangeAudit({
          actor,
          projectId: existing.projectId,
          projectName: existing.project.name,
          before: primaryBefore,
          after: primaryAfter,
        });
        if (audit) await recordAudit(audit);
      }
    }

    const projectStatus = await syncProjectStatusFromSchedule(existing.projectId, actor);
    return NextResponse.json({ tasks: next, projectId: existing.projectId, projectStatus });
  } catch (error) {
    return handleApiError(error);
  }
}
