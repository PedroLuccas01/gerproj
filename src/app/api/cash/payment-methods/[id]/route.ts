import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { requireCashAdmin } from "@/lib/cash-access";
import { mapCashPaymentMethod } from "@/lib/cash-mappers";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    await requireCashAdmin();
    const { id } = await params;
    const body = (await request.json()) as { name?: string; active?: boolean };

    const data: { name?: string; active?: boolean } = {};
    if (body.name !== undefined) {
      const name = body.name.trim();
      if (!name) return jsonError("Nome é obrigatório.");
      data.name = name;
    }
    if (body.active !== undefined) data.active = body.active;
    if (Object.keys(data).length === 0) return jsonError("Nenhum campo para atualizar.");

    const saved = await prisma.cashPaymentMethod.update({ where: { id }, data });
    return NextResponse.json(mapCashPaymentMethod(saved));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    await requireCashAdmin();
    const { id } = await params;
    const used = await prisma.cashTransaction.count({ where: { paymentMethodId: id } });
    if (used > 0) {
      const saved = await prisma.cashPaymentMethod.update({
        where: { id },
        data: { active: false },
      });
      return NextResponse.json(mapCashPaymentMethod(saved));
    }
    await prisma.cashPaymentMethod.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
