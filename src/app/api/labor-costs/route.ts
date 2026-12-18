import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/access";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { costResponse, ensureScheduleSettings, readCostInput } from "@/lib/labor-cost-server";
import { publicCollaboratorWhere } from "@/lib/internal-collaborator";
import { prisma } from "@/lib/prisma";
import { requireAccess } from "@/lib/session";

const includeCollaborator = {
  collaborator: { select: { name: true, role: true, area: true, active: true } },
} as const;

export async function GET() {
  try {
    const access = await requireAccess();
    requireAdmin(access);
    const settings = await ensureScheduleSettings();
    const rows = await prisma.collaboratorLaborCost.findMany({
      where: { collaborator: publicCollaboratorWhere() },
      include: includeCollaborator,
      orderBy: { collaborator: { name: "asc" } },
    });
    return NextResponse.json({
      settings,
      items: rows.map(costResponse),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await requireAccess();
    requireAdmin(access);
    const body = (await request.json()) as {
      collaboratorId?: string;
      salary?: unknown;
      entries?: unknown;
      days?: unknown;
    };
    const collaboratorId = body.collaboratorId?.trim() ?? "";
    if (!collaboratorId) return jsonError("Selecione o colaborador.");
    const parsed = readCostInput(body);
    if ("error" in parsed) return jsonError(parsed.error ?? "Dados inválidos.");

    const collaborator = await prisma.collaborator.findUnique({ where: { id: collaboratorId } });
    if (!collaborator) return jsonError("Colaborador não encontrado.", 404);
    const existing = await prisma.collaboratorLaborCost.findUnique({ where: { collaboratorId } });
    if (existing) return jsonError("Este colaborador já tem um custo lançado.");

    const created = await prisma.collaboratorLaborCost.create({
      data: {
        collaboratorId,
        salary: parsed.input.salary,
        entries: parsed.input.entries as unknown as Prisma.InputJsonValue,
        days: parsed.input.days as unknown as Prisma.InputJsonValue,
      },
      include: includeCollaborator,
    });
    return NextResponse.json(costResponse(created));
  } catch (error) {
    return handleApiError(error);
  }
}
