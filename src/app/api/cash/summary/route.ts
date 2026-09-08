import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { buildMonthlySummary } from "@/lib/cash-calculations";
import { requireCashAdmin } from "@/lib/cash-access";
import { loadCashState } from "@/lib/cash-service";

export async function GET(request: Request) {
  try {
    await requireCashAdmin();
    const { searchParams } = new URL(request.url);
    const yearRaw = searchParams.get("year");
    const year = yearRaw ? Number(yearRaw) : new Date().getFullYear();
    if (!Number.isFinite(year) || year < 2000 || year > 2100) {
      return jsonError("Ano inválido.");
    }

    const state = await loadCashState();
    const summary = buildMonthlySummary(
      year,
      state.settings.openingBalance,
      state.transactions.map((tx) => ({
        date: tx.date,
        amount: tx.amount,
        flowType: tx.flowType,
        categoryId: tx.categoryId,
        categoryName: tx.categoryName,
      })),
    );
    return NextResponse.json(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
