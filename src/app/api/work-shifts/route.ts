import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/access";
import { isAllocatedToProject } from "@/lib/access-shared";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { parseEntries, parseSchedule, summarizeLaborCost, defaultSchedule } from "@/lib/labor-cost";
import { prisma } from "@/lib/prisma";
import { distanceMeters } from "@/lib/geo";
import { requireAccess } from "@/lib/session";
import { publicCollaboratorWhere } from "@/lib/internal-collaborator";
import { closeExpiredShifts } from "@/lib/shift-auto-end";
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
    arrivedAt: Date | null;
    startedOutside: boolean;
    startDistance: number | null;
    exitedAt: Date | null;
    autoEndAt: Date | null;
    endReason: string | null;
    collaborator: { name: string; laborCost: { salary: number; entries: unknown; days: unknown } | null };
    project: { name: string; client: { name: string } | null };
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
    clientName: row.project.client?.name ?? null,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt?.toISOString() ?? null,
    arrivedAt: row.arrivedAt?.toISOString() ?? null,
    startedOutside: row.startedOutside,
    startDistance: row.startDistance,
    exitedAt: row.exitedAt?.toISOString() ?? null,
    autoEndAt: row.autoEndAt?.toISOString() ?? null,
    endReason: row.endReason,
    hours,
    hourlyRate: rate,
    cost: hours != null && rate != null ? hours * rate : null,
  };
}

const include = {
  collaborator: { select: { name: true, laborCost: true } },
  project: { select: { name: true, client: { select: { name: true } } } },
} as const;

const ARRIVAL_WINDOW_MS = 16 * 3_600_000;

/** Última chegada ao local da empresa desde o fim da jornada anterior. */
async function findArrival(collaboratorId: string, clientId: string, now: Date) {
  const lastEnded = await prisma.workShift.findFirst({
    where: { collaboratorId, endedAt: { not: null, lte: now } },
    orderBy: { endedAt: "desc" },
    select: { endedAt: true },
  });
  const floor = Math.max(now.getTime() - ARRIVAL_WINDOW_MS, lastEnded?.endedAt?.getTime() ?? 0);
  const arrival = await prisma.siteArrival.findFirst({
    where: { collaboratorId, clientId, arrivedAt: { gte: new Date(floor), lte: now } },
    orderBy: { arrivedAt: "desc" },
  });
  return arrival?.arrivedAt ?? null;
}

function coordinate(value: unknown, limit: number) {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
}

export async function GET(request: Request) {
  try {
    const access = await requireAccess();
    await closeExpiredShifts();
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
              exitedAt: open.exitedAt?.toISOString() ?? null,
              autoEndAt: open.autoEndAt?.toISOString() ?? null,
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
    const body = (await request.json()) as {
      projectId?: string;
      latitude?: unknown;
      longitude?: unknown;
    };
    const projectId = body.projectId?.trim() ?? "";
    if (!projectId) return jsonError("Selecione o projeto.");

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        team: { select: { collaboratorId: true } },
        client: { select: { id: true, latitude: true, longitude: true, radiusMeters: true } },
      },
    });
    if (!project) return jsonError("Projeto não encontrado.", 404);
    if (!access.isManagement && !isAllocatedToProject(project, access.collaboratorId)) {
      return jsonError("Você não está neste projeto.", 403);
    }

    await closeExpiredShifts();
    const open = await prisma.workShift.findFirst({
      where: { collaboratorId: access.collaboratorId, endedAt: null },
      include: { project: { select: { name: true } } },
    });
    if (open) {
      return jsonError(`Finalize a jornada em ${open.project.name} antes de iniciar outra.`);
    }

    const now = new Date();
    const latitude = coordinate(body.latitude, 90);
    const longitude = coordinate(body.longitude, 180);
    const site = project.client;
    const distance =
      latitude != null && longitude != null && site?.latitude != null && site.longitude != null
        ? distanceMeters({ latitude, longitude }, { latitude: site.latitude, longitude: site.longitude })
        : null;
    const startedOutside = distance != null && site != null && distance > site.radiusMeters;
    const arrivedAt = site && !startedOutside ? await findArrival(access.collaboratorId, site.id, now) : null;

    const created = await prisma.workShift.create({
      data: {
        collaboratorId: access.collaboratorId,
        projectId,
        startedAt: now,
        arrivedAt,
        startedOutside,
        startLatitude: latitude,
        startLongitude: longitude,
        startDistance: distance,
      },
      include,
    });
    return NextResponse.json({
      id: created.id,
      projectId: created.projectId,
      projectName: created.project.name,
      startedAt: created.startedAt.toISOString(),
      arrivedAt: created.arrivedAt?.toISOString() ?? null,
      startedOutside: created.startedOutside,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
