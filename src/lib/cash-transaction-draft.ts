import type { CashFlowType, CashTransactionDraft } from "@/lib/cash-types";

export type ParsedCashTransactionDraft =
  | { error: string }
  | {
      draft: {
        date: Date;
        description: string;
        categoryId: string;
        paymentMethodId: string;
        documentRef: string;
        amount: number;
        flowType: CashFlowType;
      };
    };

export function parseCashTransactionDraft(
  body: Partial<CashTransactionDraft>,
): ParsedCashTransactionDraft {
  const date = body.date?.trim();
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { error: "Informe uma data válida." };
  }
  const categoryId = body.categoryId?.trim();
  if (!categoryId) return { error: "Selecione uma categoria." };
  const paymentMethodId = body.paymentMethodId?.trim();
  if (!paymentMethodId) return { error: "Selecione a forma de pagamento." };
  if (body.flowType !== "in" && body.flowType !== "out") {
    return { error: "Informe se é entrada ou saída." };
  }
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: "Informe um valor maior que zero." };
  }
  return {
    draft: {
      date: new Date(`${date}T12:00:00`),
      description: body.description?.trim() ?? "",
      categoryId,
      paymentMethodId,
      documentRef: body.documentRef?.trim() ?? "",
      amount,
      flowType: body.flowType,
    },
  };
}
