import { put } from "@vercel/blob";
import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { requireCashAdmin } from "@/lib/cash-access";
import { mapCashAttachment } from "@/lib/cash-mappers";
import {
  sanitizeAttachmentName,
  validateCommentAttachment,
} from "@/lib/comment-attachments";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

const MAX_ATTACHMENTS = 2;

export async function POST(request: Request, { params }: Params) {
  try {
    await requireCashAdmin();
    const { id: transactionId } = await params;

    const transaction = await prisma.cashTransaction.findUnique({
      where: { id: transactionId },
      include: { attachments: true },
    });
    if (!transaction) return jsonError("Lançamento não encontrado.", 404);
    if (transaction.attachments.length >= MAX_ATTACHMENTS) {
      return jsonError("Cada lançamento aceita no máximo 2 anexos.");
    }

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return jsonError("Selecione um arquivo.");

    const validationError = validateCommentAttachment(file);
    if (validationError) return jsonError(validationError);

    const safeName = sanitizeAttachmentName(file.name || "arquivo");
    const pathname = `cash/${transactionId}/${crypto.randomUUID()}-${safeName}`;
    const blob = await put(pathname, file, {
      access: "public",
      contentType: file.type,
      addRandomSuffix: false,
    });

    const created = await prisma.cashTransactionAttachment.create({
      data: {
        transactionId,
        url: blob.url,
        pathname: blob.pathname,
        name: file.name,
        mime: file.type,
        size: file.size,
        sortOrder: transaction.attachments.length,
      },
    });

    return NextResponse.json(mapCashAttachment(created));
  } catch (error) {
    return handleApiError(error);
  }
}
