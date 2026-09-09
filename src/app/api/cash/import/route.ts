import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { requireCashAdmin } from "@/lib/cash-access";
import { importCashTransactions } from "@/lib/cash-service";
import type { CashBalanceImportMode, CashImportTransaction } from "@/lib/cash-types";

export const maxDuration = 60;

type ImportBody = {
  balanceMode?: CashBalanceImportMode;
  useImportedCompanyName?: boolean;
  transactions?: CashImportTransaction[];
  importedOpeningBalance?: number;
  importedCompanyName?: string;
};

export async function POST(request: Request) {
  try {
    await requireCashAdmin();
    const body = (await request.json()) as ImportBody;
    const balanceMode = body.balanceMode ?? "keep";
    if (balanceMode !== "keep" && balanceMode !== "replace" && balanceMode !== "sum") {
      return jsonError("Modo de saldo inválido.");
    }

    const imported = await importCashTransactions({
      balanceMode,
      useImportedCompanyName: Boolean(body.useImportedCompanyName),
      importedOpeningBalance: body.importedOpeningBalance ?? 0,
      importedCompanyName: body.importedCompanyName ?? "",
      transactions: body.transactions ?? [],
    });

    return NextResponse.json({ imported });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("IMPORT_")) {
      return jsonError(error.message.replace(/^IMPORT_/, ""));
    }
    return handleApiError(error);
  }
}
