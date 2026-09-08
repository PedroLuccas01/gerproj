import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { requireCashAdmin } from "@/lib/cash-access";
import { deleteCommentAttachment } from "@/lib/comment-blob";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string; attachmentId: string }> };

export async function DELETE(_request: Request, { params }: Params) {
  try {
    await requireCashAdmin();
    const { id: transactionId, attachmentId } = await params;

    const attachment = await prisma.cashTransactionAttachment.findFirst({
      where: { id: attachmentId, transactionId },
    });
    if (!attachment) return jsonError("Anexo não encontrado.", 404);

    await prisma.cashTransactionAttachment.delete({ where: { id: attachmentId } });
    await deleteCommentAttachment(attachment.pathname);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
