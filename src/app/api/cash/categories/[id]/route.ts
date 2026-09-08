import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { requireCashAdmin } from "@/lib/cash-access";
import { mapCashCategory } from "@/lib/cash-mappers";
import { prisma } from "@/lib/prisma";
import type { CashFlowType } from "@/lib/cash-types";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    await requireCashAdmin();
    const { id } = await params;
    const body = (await request.json()) as {
      name?: string;
      flowType?: CashFlowType;
      active?: boolean;
    };

    const data: { name?: string; flowType?: CashFlowType; active?: boolean } = {};
    if (body.name !== undefined) {
      const name = body.name.trim();
      if (!name) return jsonError("Nome da categoria é obrigatório.");
      data.name = name;
    }
    if (body.flowType !== undefined) {
      if (body.flowType !== "in" && body.flowType !== "out") {
        return jsonError("Tipo de categoria inválido.");
      }
      data.flowType = body.flowType;
    }
    if (body.active !== undefined) data.active = body.active;
    if (Object.keys(data).length === 0) return jsonError("Nenhum campo para atualizar.");

    const saved = await prisma.cashCategory.update({ where: { id }, data });
    return NextResponse.json(mapCashCategory(saved));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    await requireCashAdmin();
    const { id } = await params;
    const used = await prisma.cashTransaction.count({ where: { categoryId: id } });
    if (used > 0) {
      const saved = await prisma.cashCategory.update({
        where: { id },
        data: { active: false },
      });
      return NextResponse.json(mapCashCategory(saved));
    }
    await prisma.cashCategory.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
