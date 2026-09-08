import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { requireCashAdmin } from "@/lib/cash-access";
import { mapCashCategory } from "@/lib/cash-mappers";
import { prisma } from "@/lib/prisma";
import type { CashFlowType } from "@/lib/cash-types";

export async function POST(request: Request) {
  try {
    await requireCashAdmin();
    const body = (await request.json()) as { name?: string; flowType?: CashFlowType };
    const name = body.name?.trim();
    if (!name) return jsonError("Nome da categoria é obrigatório.");
    if (body.flowType !== "in" && body.flowType !== "out") {
      return jsonError("Informe se a categoria é entrada ou saída.");
    }

    const created = await prisma.cashCategory.create({
      data: {
        name,
        flowType: body.flowType,
        sortOrder: await prisma.cashCategory.count(),
      },
    });
    return NextResponse.json(mapCashCategory(created));
  } catch (error) {
    return handleApiError(error);
  }
}
