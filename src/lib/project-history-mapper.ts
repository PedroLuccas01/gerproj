import type {
  ProjectHistoryAttachment,
  ProjectHistoryEntry as DbEntry,
  ProjectHistoryMention,
} from "@prisma/client";
import type { CommentAttachment, ProjectHistoryEntry } from "./types";

export type DbHistoryEntry = DbEntry & {
  mentions: ProjectHistoryMention[];
  attachments: ProjectHistoryAttachment[];
};

export function mapHistoryAttachment(row: ProjectHistoryAttachment): CommentAttachment {
  return {
    id: row.id,
    url: row.url,
    pathname: row.pathname,
    name: row.name,
    mime: row.mime,
    size: row.size,
    sortOrder: row.sortOrder,
  };
}

function legacyAttachment(row: DbEntry): CommentAttachment | null {
  if (!row.attachmentUrl || !row.attachmentMime) return null;
  return {
    id: `legacy-${row.id}`,
    url: row.attachmentUrl,
    pathname: row.attachmentPathname ?? "",
    name: row.attachmentName ?? "Anexo",
    mime: row.attachmentMime,
    size: row.attachmentSize ?? 0,
    sortOrder: 0,
  };
}

export function mapProjectHistoryEntry(row: DbHistoryEntry): ProjectHistoryEntry {
  const attachments = row.attachments.length
    ? [...row.attachments]
        .sort((left, right) => left.sortOrder - right.sortOrder)
        .map(mapHistoryAttachment)
    : (() => {
        const legacy = legacyAttachment(row);
        return legacy ? [legacy] : [];
      })();

  const first = attachments[0];

  return {
    id: row.id,
    projectId: row.projectId,
    taskId: row.taskId,
    authorId: row.authorId,
    authorName: row.authorName,
    authorEmail: row.authorEmail,
    content: row.content,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    mentionIds: row.mentions.map((mention) => mention.collaboratorId),
    attachments,
    attachmentUrl: first?.url ?? row.attachmentUrl,
    attachmentPathname: first?.pathname ?? row.attachmentPathname,
    attachmentName: first?.name ?? row.attachmentName,
    attachmentMime: first?.mime ?? row.attachmentMime,
    attachmentSize: first?.size ?? row.attachmentSize,
  };
}
