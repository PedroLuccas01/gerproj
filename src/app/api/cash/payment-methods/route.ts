import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { requireCashAdmin } from "@/lib/cash-access";
import { mapCashPaymentMethod } from "@/lib/cash-mappers";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    await requireCashAdmin();
    const body = (await request.json()) as { name?: string };
    const name = body.name?.trim();
    if (!name) return jsonError("Nome da forma de pagamento é obrigatório.");

    const created = await prisma.cashPaymentMethod.create({
      data: {
        name,
        sortOrder: await prisma.cashPaymentMethod.count(),
      },
    });
    return NextResponse.json(mapCashPaymentMethod(created));
  } catch (error) {
    return handleApiError(error);
  }
}
