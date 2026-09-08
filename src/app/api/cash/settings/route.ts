import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { requireCashAdmin } from "@/lib/cash-access";
import { mapCashSettings } from "@/lib/cash-mappers";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request) {
  try {
    await requireCashAdmin();
    const body = (await request.json()) as {
      companyName?: string;
      openingBalance?: number;
    };

    const data: { companyName?: string; openingBalance?: number } = {};
    if (body.companyName !== undefined) data.companyName = body.companyName.trim();
    if (body.openingBalance !== undefined) {
      if (!Number.isFinite(body.openingBalance)) return jsonError("Saldo inicial inválido.");
      data.openingBalance = body.openingBalance;
    }
    if (Object.keys(data).length === 0) return jsonError("Nenhum campo para atualizar.");

    const saved = await prisma.cashSettings.update({
      where: { id: "default" },
      data,
    });
    return NextResponse.json(mapCashSettings(saved));
  } catch (error) {
    return handleApiError(error);
  }
}
