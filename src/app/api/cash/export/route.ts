import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { requireCashAdmin } from "@/lib/cash-access";
import { buildCashWorkbook, cashWorkbookToBuffer } from "@/lib/cash-excel";
import { loadCashState } from "@/lib/cash-service";

export async function GET(request: Request) {
  try {
    await requireCashAdmin();
    const { searchParams } = new URL(request.url);
    const yearRaw = searchParams.get("year");
    const year = yearRaw ? Number(yearRaw) : new Date().getFullYear();
    if (!Number.isFinite(year)) return jsonError("Ano inválido.");

    const state = await loadCashState();
    const wb = buildCashWorkbook(state, year);
    const buffer = cashWorkbookToBuffer(wb);
    const filename = `controle-de-caixa-${year}.xlsx`;

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
