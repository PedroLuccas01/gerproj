import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { buildImportPreview } from "@/lib/cash-calculations";
import { requireCashAdmin } from "@/lib/cash-access";
import { parseCashWorkbook } from "@/lib/cash-excel";
import { loadCashState } from "@/lib/cash-service";

export async function POST(request: Request) {
  try {
    await requireCashAdmin();
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return jsonError("Selecione um arquivo Excel.");

    const buffer = await file.arrayBuffer();
    let parsed;
    try {
      parsed = parseCashWorkbook(buffer);
    } catch (error) {
      return jsonError(error instanceof Error ? error.message : "Planilha inválida.");
    }

    const state = await loadCashState();
    const hasExistingData = state.transactions.length > 0;

    const preview = buildImportPreview({
      hasExistingData,
      currentOpeningBalance: state.settings.openingBalance,
      currentCompanyName: state.settings.companyName,
      importedOpeningBalance: parsed.openingBalance,
      importedCompanyName: parsed.companyName,
      existingTransactions: state.transactions.map((tx) => ({
        date: tx.date,
        description: tx.description,
        amount: tx.amount,
        flowType: tx.flowType,
        categoryName: tx.categoryName,
      })),
      importedTransactions: parsed.transactions,
    });

    return NextResponse.json({
      preview,
      summaryYear: parsed.summaryYear,
      listCategories: parsed.categories,
      listPaymentMethods: parsed.paymentMethods,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
