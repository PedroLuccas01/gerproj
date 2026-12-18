import { del } from "@vercel/blob";
import type { CommentAttachmentInput } from "./comment-attachments";
import { MAX_COMMENT_ATTACHMENTS } from "./comment-attachments";

export async function deleteCommentAttachment(pathname: string | null | undefined) {
  if (!pathname) return;
  try {
    await del(pathname);
  } catch {
    /* blob may already be gone */
  }
}

export async function deleteCommentAttachments(pathnames: Array<string | null | undefined>) {
  await Promise.all(pathnames.map((pathname) => deleteCommentAttachment(pathname)));
}

export function attachmentDataFromInput(attachment?: CommentAttachmentInput | null) {
  if (!attachment?.url || !attachment.pathname) return null;
  return {
    attachmentUrl: attachment.url,
    attachmentPathname: attachment.pathname,
    attachmentName: attachment.fileName,
    attachmentMime: attachment.mimeType,
    attachmentSize: attachment.size,
  };
}

export function attachmentRowsFromInputs(
  inputs: CommentAttachmentInput[],
  startOrder = 0,
) {
  return inputs.slice(0, MAX_COMMENT_ATTACHMENTS).map((attachment, index) => ({
    url: attachment.url,
    pathname: attachment.pathname,
    name: attachment.fileName,
    mime: attachment.mimeType,
    size: attachment.size,
    sortOrder: startOrder + index,
  }));
}

export function normalizeAttachmentInputs(
  attachments?: CommentAttachmentInput[] | null,
  attachment?: CommentAttachmentInput | null,
) {
  const merged = [...(attachments ?? []), ...(attachment ? [attachment] : [])].filter(
    (item) => item.url && item.pathname,
  );
  return merged.slice(0, MAX_COMMENT_ATTACHMENTS);
}

export function clearAttachmentData() {
  return {
    attachmentUrl: null,
    attachmentPathname: null,
    attachmentName: null,
    attachmentMime: null,
    attachmentSize: null,
  };
}
