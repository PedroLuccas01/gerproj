import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { requireCashAdmin } from "@/lib/cash-access";
import { CASH_TRANSACTION_INCLUDE, mapCashTransaction } from "@/lib/cash-mappers";
import { loadCashState } from "@/lib/cash-service";
import { parseCashTransactionDraft } from "@/lib/cash-transaction-draft";
import { prisma } from "@/lib/prisma";
import type { CashTransactionDraft } from "@/lib/cash-types";

export async function POST(request: Request) {
  try {
    await requireCashAdmin();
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

    const created = await prisma.cashTransaction.create({
      data: draft,
      include: CASH_TRANSACTION_INCLUDE,
    });

    const state = await loadCashState();
    const mapped = state.transactions.find((tx) => tx.id === created.id);
    return NextResponse.json(mapped ?? mapCashTransaction(created, 0));
  } catch (error) {
    return handleApiError(error);
  }
}
