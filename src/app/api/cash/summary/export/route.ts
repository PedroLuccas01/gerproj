import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { requireCashAdmin } from "@/lib/cash-access";
import { loadCashState } from "@/lib/cash-service";
import {
  buildCashSummaryReport,
  cashSummaryFileBase,
  cashSummaryPdf,
  cashSummaryWorkbook,
} from "@/lib/cash-summary-export";

function monthParam(value: string | null, fallback: number) {
  if (!value) return fallback;
  const month = Number(value);
  return Number.isInteger(month) && month >= 1 && month <= 12 ? month : null;
}

export async function GET(request: Request) {
  try {
    await requireCashAdmin();
    const { searchParams } = new URL(request.url);
    const year = Number(searchParams.get("year") ?? new Date().getFullYear());
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return jsonError("Ano inválido.");
    const from = monthParam(searchParams.get("from"), 1);
    const to = monthParam(searchParams.get("to"), 12);
    if (from == null || to == null) return jsonError("Período inválido.");
    const format = searchParams.get("format") === "pdf" ? "pdf" : "xlsx";

    const state = await loadCashState();
    const report = buildCashSummaryReport(state, year, Math.min(from, to), Math.max(from, to));
    const base = cashSummaryFileBase(report);

    if (format === "pdf") {
      const buffer = await cashSummaryPdf(report);
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${base}.pdf"`,
        },
      });
    }

    const buffer = cashSummaryWorkbook(report);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${base}.xlsx"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
