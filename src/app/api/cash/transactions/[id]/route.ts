import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { requireCashAdmin } from "@/lib/cash-access";
import { CASH_TRANSACTION_INCLUDE, mapCashTransaction } from "@/lib/cash-mappers";
import { loadCashState } from "@/lib/cash-service";
import { parseCashTransactionDraft } from "@/lib/cash-transaction-draft";
import { deleteCommentAttachment } from "@/lib/comment-blob";
import { prisma } from "@/lib/prisma";
import type { CashTransactionDraft } from "@/lib/cash-types";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    await requireCashAdmin();
    const { id } = await params;
    const parsed = parseCashTransactionDraft((await request.json()) as CashTransactionDraft);
    if ("error" in parsed) return jsonError(parsed.error);
    const { draft } = parsed;

    const [category, method] = await Promise.all([
      prisma.cashCategory.findUnique({ where: { id: draft.categoryId } }),
      prisma.cashPaymentMethod.findUnique({ where: { id: draft.paymentMethodId } }),
    ]);
    if (!category || !category.active) return jsonError("Categoria inválida.");
    if (!method || !method.active) return jsonError("Forma de pagamento inválida.");
    if (category.flowType !== draft.flowType) {
      return jsonError("A categoria não corresponde ao tipo de lançamento.");
    }

    const saved = await prisma.cashTransaction.update({
      where: { id },
      data: draft,
      include: CASH_TRANSACTION_INCLUDE,
    });

    const state = await loadCashState();
    const mapped = state.transactions.find((tx) => tx.id === saved.id);
    return NextResponse.json(mapped ?? mapCashTransaction(saved, 0));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    await requireCashAdmin();
    const { id } = await params;
    const existing = await prisma.cashTransaction.findUnique({
      where: { id },
      include: { attachments: true },
    });
    if (!existing) return jsonError("Lançamento não encontrado.", 404);

    await prisma.cashTransaction.delete({ where: { id } });
    await Promise.all(existing.attachments.map((item) => deleteCommentAttachment(item.pathname)));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
