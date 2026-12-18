import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/access";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { costResponse, readCostInput } from "@/lib/labor-cost-server";
import { prisma } from "@/lib/prisma";
import { requireAccess } from "@/lib/session";

type Params = { params: Promise<{ id: string }> };

const includeCollaborator = {
  collaborator: { select: { name: true, role: true, area: true, active: true } },
} as const;

export async function PATCH(request: Request, { params }: Params) {
  try {
    const access = await requireAccess();
    requireAdmin(access);
    const { id } = await params;
    const existing = await prisma.collaboratorLaborCost.findUnique({ where: { id } });
    if (!existing) return jsonError("Lançamento não encontrado.", 404);

    const body = (await request.json()) as {
      salary?: unknown;
      entries?: unknown;
      days?: unknown;
    };
    const parsed = readCostInput(body);
    if ("error" in parsed) return jsonError(parsed.error ?? "Dados inválidos.");

    const updated = await prisma.collaboratorLaborCost.update({
      where: { id },
      data: {
        salary: parsed.input.salary,
        entries: parsed.input.entries as unknown as Prisma.InputJsonValue,
        days: parsed.input.days as unknown as Prisma.InputJsonValue,
      },
      include: includeCollaborator,
    });
    return NextResponse.json(costResponse(updated));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const access = await requireAccess();
    requireAdmin(access);
    const { id } = await params;
    const existing = await prisma.collaboratorLaborCost.findUnique({ where: { id } });
    if (!existing) return jsonError("Lançamento não encontrado.", 404);
    await prisma.collaboratorLaborCost.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
