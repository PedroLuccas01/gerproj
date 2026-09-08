import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { requireCashAdmin } from "@/lib/cash-access";
import { resolveCategoryId, resolvePaymentMethodId } from "@/lib/cash-service";
import { prisma } from "@/lib/prisma";
import type { CashBalanceImportMode, CashImportTransaction } from "@/lib/cash-types";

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

    const rows = body.transactions ?? [];
    const toImport = rows.filter((tx) => !tx.invalid && !tx.duplicate);
    if (toImport.length === 0) return jsonError("Nenhum lançamento válido para importar.");

    const settings = await prisma.cashSettings.findUniqueOrThrow({ where: { id: "default" } });
    let openingBalance = settings.openingBalance;
    if (balanceMode === "replace") openingBalance = body.importedOpeningBalance ?? 0;
    if (balanceMode === "sum") {
      openingBalance = settings.openingBalance + (body.importedOpeningBalance ?? 0);
    }

    const companyName =
      body.useImportedCompanyName && body.importedCompanyName?.trim()
        ? body.importedCompanyName.trim()
        : settings.companyName;

    await prisma.cashSettings.update({
      where: { id: "default" },
      data: { openingBalance, companyName },
    });

    for (const row of toImport) {
      const categoryId = await resolveCategoryId(row.categoryName, row.flowType);
      const paymentMethodId = await resolvePaymentMethodId(row.paymentMethodName);
      if (!categoryId || !paymentMethodId) continue;

      await prisma.cashTransaction.create({
        data: {
          date: new Date(`${row.date}T12:00:00`),
          description: row.description,
          categoryId,
          paymentMethodId,
          documentRef: row.documentRef,
          amount: row.amount,
          flowType: row.flowType,
        },
      });
    }

    return NextResponse.json({ imported: toImport.length });
  } catch (error) {
    return handleApiError(error);
  }
}
