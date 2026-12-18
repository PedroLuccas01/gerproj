import { NextResponse } from "next/server";
import {
  assertCanViewProject,
  assertCanWriteProjectHistory,
  loadProjectForAccess,
} from "@/lib/access";
import { handleApiError, jsonError } from "@/lib/api-utils";
import type { CommentAttachmentInput } from "@/lib/comment-attachments";
import { MAX_COMMENT_ATTACHMENTS } from "@/lib/comment-attachments";
import { attachmentRowsFromInputs, normalizeAttachmentInputs } from "@/lib/comment-blob";
import { createHistoryNotifications } from "@/lib/history-notifications";
import {
  filterPublicCollaborators,
  publicCollaboratorWhere,
  stripInternalCollaboratorIds,
} from "@/lib/internal-collaborator";
import { mapProjectHistoryEntry } from "@/lib/project-history-mapper";
import { parseMentionIds, projectTeamMembers } from "@/lib/project-history";
import { mapCollaborator } from "@/lib/mappers";
import { prisma } from "@/lib/prisma";
import { requireAccess } from "@/lib/session";

type Params = { params: Promise<{ id: string }> };

const HISTORY_INCLUDE = {
  mentions: true,
  attachments: { orderBy: { sortOrder: "asc" as const } },
} as const;

export async function GET(request: Request, { params }: Params) {
  try {
    const access = await requireAccess();
    const { id: projectId } = await params;
    await assertCanViewProject(access, projectId);

    const url = new URL(request.url);
    const q = url.searchParams.get("q")?.trim() ?? "";
    const scope = url.searchParams.get("scope");
    const taskId = url.searchParams.get("taskId")?.trim() ?? "";

    const rows = await prisma.projectHistoryEntry.findMany({
      where: {
        projectId,
        ...(scope === "project" ? { taskId: null } : {}),
        ...(taskId ? { taskId } : {}),
        ...(q ? { content: { contains: q, mode: "insensitive" } } : {}),
      },
      include: HISTORY_INCLUDE,
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return NextResponse.json({ items: rows.map(mapProjectHistoryEntry) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, { params }: Params) {
  try {
    const access = await requireAccess();
    const { id: projectId } = await params;
    await assertCanWriteProjectHistory(access, projectId);

    const body = (await request.json()) as {
      content?: string;
      attachment?: CommentAttachmentInput | null;
      attachments?: CommentAttachmentInput[] | null;
      taskId?: string | null;
    };
    const content = body.content?.trim() ?? "";
    const attachmentInputs = normalizeAttachmentInputs(body.attachments, body.attachment);
    if (!content && !attachmentInputs.length) {
      return jsonError("Informe o comentário ou anexe um arquivo.");
    }
    if (attachmentInputs.length > MAX_COMMENT_ATTACHMENTS) {
      return jsonError(`Cada comentário aceita no máximo ${MAX_COMMENT_ATTACHMENTS} anexos.`);
    }

    const taskId = body.taskId?.trim() || null;
    if (taskId) {
      const task = await prisma.task.findFirst({ where: { id: taskId, projectId } });
      if (!task) return jsonError("Atividade não encontrada neste projeto.", 404);
    }

    const project = await loadProjectForAccess(projectId);
    const collaborators = filterPublicCollaborators(
      await prisma.collaborator.findMany({ where: { active: true, ...publicCollaboratorWhere() } }),
    );
    const members = projectTeamMembers(
      {
        leaderId: project.leaderId,
        teamIds: project.team.map((row) => row.collaboratorId),
      },
      collaborators.map(mapCollaborator),
    );
    const mentionIds = (await stripInternalCollaboratorIds(
      parseMentionIds(content, members),
    ));

    const created = await prisma.projectHistoryEntry.create({
      data: {
        projectId,
        taskId,
        authorId: access.id,
        authorName: access.name,
        authorEmail: access.email,
        content: content || attachmentInputs[0]?.fileName || "Anexo",
        attachments: attachmentInputs.length
          ? { create: attachmentRowsFromInputs(attachmentInputs) }
          : undefined,
        mentions: mentionIds.length
          ? { create: mentionIds.map((collaboratorId) => ({ collaboratorId })) }
          : undefined,
      },
      include: HISTORY_INCLUDE,
    });

    await createHistoryNotifications({
      entryId: created.id,
      projectId,
      taskId,
      mentionIds,
      authorEmail: access.email,
    });

    return NextResponse.json(mapProjectHistoryEntry(created));
  } catch (error) {
    return handleApiError(error);
  }
}
