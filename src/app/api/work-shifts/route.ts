import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/access";
import { isAllocatedToProject } from "@/lib/access-shared";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { parseEntries, parseSchedule, summarizeLaborCost, defaultSchedule } from "@/lib/labor-cost";
import { prisma } from "@/lib/prisma";
import { requireAccess } from "@/lib/session";
import { publicCollaboratorWhere } from "@/lib/internal-collaborator";
import { monthWindow, shiftHours, shiftHoursWithin } from "@/lib/work-shifts";

function hourlyRate(cost: { salary: number; entries: unknown; days: unknown } | null) {
  if (!cost) return null;
  const days = parseSchedule(cost.days) ?? defaultSchedule();
  const entries = parseEntries(cost.entries) ?? [];
  return summarizeLaborCost({ salary: cost.salary, entries, days }).hourlyCost;
}

function mapShift(
  row: {
    id: string;
    collaboratorId: string;
    projectId: string;
    startedAt: Date;
    endedAt: Date | null;
    collaborator: { name: string; laborCost: { salary: number; entries: unknown; days: unknown } | null };
    project: { name: string };
  },
  rate: number | null,
) {
  const hours = row.endedAt ? shiftHours(row.startedAt, row.endedAt) : null;
  return {
    id: row.id,
    collaboratorId: row.collaboratorId,
    collaboratorName: row.collaborator.name,
    projectId: row.projectId,
    projectName: row.project.name,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt?.toISOString() ?? null,
    hours,
    hourlyRate: rate,
    cost: hours != null && rate != null ? hours * rate : null,
  };
}

const include = {
  collaborator: { select: { name: true, laborCost: true } },
  project: { select: { name: true } },
} as const;

export async function GET(request: Request) {
  try {
    const access = await requireAccess();
    const url = new URL(request.url);
    if (url.searchParams.get("scope") === "mine") {
      if (!access.collaboratorId) return NextResponse.json({ open: null });
      const open = await prisma.workShift.findFirst({
        where: { collaboratorId: access.collaboratorId, endedAt: null },
        include,
        orderBy: { startedAt: "desc" },
      });
      return NextResponse.json({
        open: open
          ? {
              id: open.id,
              projectId: open.projectId,
              projectName: open.project.name,
              startedAt: open.startedAt.toISOString(),
            }
          : null,
      });
    }

    requireAdmin(access);
    const collaboratorId = url.searchParams.get("collaboratorId")?.trim() ?? "";
    const projectId = url.searchParams.get("projectId")?.trim() ?? "";
    const month = url.searchParams.get("month")?.trim() ?? "";
    const monthRange = month ? monthWindow(month) : null;
    if (month && !monthRange) return jsonError("Mês inválido.");
    const rows = await prisma.workShift.findMany({
      where: {
        collaborator: publicCollaboratorWhere(),
        ...(collaboratorId ? { collaboratorId } : {}),
        ...(projectId ? { projectId } : {}),
        ...(monthRange
          ? {
              endedAt: { not: null, gt: monthRange.start },
              startedAt: { lt: monthRange.end },
            }
          : {}),
      },
      include,
      orderBy: { startedAt: monthRange ? "asc" : "desc" },
      take: monthRange ? 2000 : 300,
    });
    const items = rows.flatMap((row) => {
      const rate = hourlyRate(row.collaborator.laborCost);
      const mapped = mapShift(row, rate);
      if (!monthRange || !row.endedAt) return [mapped];
      const hours = shiftHoursWithin(row.startedAt, row.endedAt, monthRange.start, monthRange.end);
      if (hours <= 0) return [];
      return [{ ...mapped, hours, cost: rate != null ? hours * rate : null }];
    });
    const hours = items.reduce((sum, item) => sum + (item.hours ?? 0), 0);
    const cost = items.reduce((sum, item) => sum + (item.cost ?? 0), 0);
    return NextResponse.json({
      items,
      hours,
      cost,
      ...(monthRange ? { monthLabel: monthRange.monthLabel, periodLabel: monthRange.periodLabel } : {}),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await requireAccess();
    if (!access.collaboratorId) {
      return jsonError("Seu usuário não está vinculado a um colaborador.");
    }
    const body = (await request.json()) as { projectId?: string };
    const projectId = body.projectId?.trim() ?? "";
    if (!projectId) return jsonError("Selecione o projeto.");

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: { team: { select: { collaboratorId: true } } },
    });
    if (!project) return jsonError("Projeto não encontrado.", 404);
    if (!access.isManagement && !isAllocatedToProject(project, access.collaboratorId)) {
      return jsonError("Você não está neste projeto.", 403);
    }

    const open = await prisma.workShift.findFirst({
      where: { collaboratorId: access.collaboratorId, endedAt: null },
      include: { project: { select: { name: true } } },
    });
    if (open) {
      return jsonError(`Finalize a jornada em ${open.project.name} antes de iniciar outra.`);
    }

    const created = await prisma.workShift.create({
      data: { collaboratorId: access.collaboratorId, projectId, startedAt: new Date() },
      include,
    });
    return NextResponse.json({
      id: created.id,
      projectId: created.projectId,
      projectName: created.project.name,
      startedAt: created.startedAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
