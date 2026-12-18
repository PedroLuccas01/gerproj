import { NextResponse } from "next/server";
import {
  assertCanDeleteProjectHistoryEntry,
  assertCanEditProjectHistoryEntry,
  loadProjectForAccess,
} from "@/lib/access";
import { handleApiError, jsonError } from "@/lib/api-utils";
import type { CommentAttachmentInput } from "@/lib/comment-attachments";
import { MAX_COMMENT_ATTACHMENTS } from "@/lib/comment-attachments";
import {
  attachmentRowsFromInputs,
  clearAttachmentData,
  deleteCommentAttachment,
  deleteCommentAttachments,
  normalizeAttachmentInputs,
} from "@/lib/comment-blob";
import { notifyNewMentions } from "@/lib/history-notifications";
import {
  filterPublicCollaborators,
  publicCollaboratorWhere,
  stripInternalCollaboratorIds,
} from "@/lib/internal-collaborator";
import { mapCollaborator } from "@/lib/mappers";
import { mapProjectHistoryEntry } from "@/lib/project-history-mapper";
import { parseMentionIds, projectTeamMembers } from "@/lib/project-history";
import { prisma } from "@/lib/prisma";
import { requireAccess } from "@/lib/session";

type Params = { params: Promise<{ id: string; entryId: string }> };

const HISTORY_INCLUDE = {
  mentions: true,
  attachments: { orderBy: { sortOrder: "asc" as const } },
} as const;

function isLegacyAttachmentId(id: string, entryId: string) {
  return id === `legacy-${entryId}`;
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const access = await requireAccess();
    const { id: projectId, entryId } = await params;

    const existing = await prisma.projectHistoryEntry.findFirst({
      where: { id: entryId, projectId },
      include: HISTORY_INCLUDE,
    });
    if (!existing) return jsonError("Registro não encontrado.", 404);

    await assertCanEditProjectHistoryEntry(access, existing);

    const body = (await request.json()) as {
      content?: string;
      attachment?: CommentAttachmentInput | null;
      attachments?: CommentAttachmentInput[] | null;
      removedAttachmentIds?: string[];
      removeAttachment?: boolean;
    };
    const content = body.content?.trim() ?? "";
    const newAttachmentInputs = normalizeAttachmentInputs(body.attachments, body.attachment);
    const removedIds = new Set(body.removedAttachmentIds ?? []);
    const removeLegacy =
      body.removeAttachment ||
      [...removedIds].some((id) => isLegacyAttachmentId(id, entryId));

    const keptAttachments = existing.attachments.filter(
      (attachment) => !removedIds.has(attachment.id),
    );
    const legacyStillPresent =
      Boolean(existing.attachmentUrl) &&
      !removeLegacy &&
      !existing.attachments.length &&
      !removedIds.has(`legacy-${entryId}`);
    const totalAttachments =
      keptAttachments.length + (legacyStillPresent ? 1 : 0) + newAttachmentInputs.length;

    if (totalAttachments > MAX_COMMENT_ATTACHMENTS) {
      return jsonError(`Cada comentário aceita no máximo ${MAX_COMMENT_ATTACHMENTS} anexos.`);
    }
    if (!content && totalAttachments === 0) {
      return jsonError("Informe o comentário ou anexe um arquivo.");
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
    const mentionIds = await stripInternalCollaboratorIds(
      parseMentionIds(content || existing.content, members),
    );

    const removedRows = existing.attachments.filter((attachment) => removedIds.has(attachment.id));
    await deleteCommentAttachments(removedRows.map((attachment) => attachment.pathname));
    if (removeLegacy && existing.attachmentPathname && !existing.attachments.length) {
      await deleteCommentAttachment(existing.attachmentPathname);
    }

    await prisma.projectHistoryMention.deleteMany({ where: { entryId } });

    if (removedRows.length) {
      await prisma.projectHistoryAttachment.deleteMany({
        where: { id: { in: removedRows.map((attachment) => attachment.id) } },
      });
    }

    const shouldMigrateLegacy = legacyStillPresent && newAttachmentInputs.length > 0;
    if (shouldMigrateLegacy) {
      await prisma.projectHistoryAttachment.create({
        data: {
          entryId,
          url: existing.attachmentUrl!,
          pathname: existing.attachmentPathname ?? "",
          name: existing.attachmentName ?? "Anexo",
          mime: existing.attachmentMime ?? "application/octet-stream",
          size: existing.attachmentSize ?? 0,
          sortOrder: 0,
        },
      });
    }

    const nextSortOrder = shouldMigrateLegacy
      ? 1
      : keptAttachments.length
        ? Math.max(...keptAttachments.map((attachment) => attachment.sortOrder)) + 1
        : 0;

    const updated = await prisma.projectHistoryEntry.update({
      where: { id: entryId },
      data: {
        content: content || existing.content,
        ...(removeLegacy || shouldMigrateLegacy ? clearAttachmentData() : {}),
        attachments: newAttachmentInputs.length
          ? { create: attachmentRowsFromInputs(newAttachmentInputs, nextSortOrder) }
          : undefined,
        mentions: mentionIds.length
          ? { create: mentionIds.map((collaboratorId) => ({ collaboratorId })) }
          : undefined,
      },
      include: HISTORY_INCLUDE,
    });

    await notifyNewMentions({
      entryId,
      projectId,
      taskId: existing.taskId,
      previousMentionIds: existing.mentions.map((mention) => mention.collaboratorId),
      nextMentionIds: mentionIds,
      authorEmail: access.email,
    });

    return NextResponse.json(mapProjectHistoryEntry(updated));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const access = await requireAccess();
    await assertCanDeleteProjectHistoryEntry(access);
    const { id: projectId, entryId } = await params;

    const existing = await prisma.projectHistoryEntry.findFirst({
      where: { id: entryId, projectId },
      include: { attachments: true },
    });
    if (!existing) return jsonError("Registro não encontrado.", 404);

    await deleteCommentAttachments([
      ...existing.attachments.map((attachment) => attachment.pathname),
      existing.attachmentPathname,
    ]);
    await prisma.projectHistoryEntry.delete({ where: { id: entryId } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
