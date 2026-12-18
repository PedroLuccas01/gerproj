import { Prisma } from "@prisma/client";
import {
  defaultSchedule,
  parseEntries,
  parseSchedule,
  scheduleError,
  summarizeLaborCost,
  type LaborCostInput,
} from "@/lib/labor-cost";
import { prisma } from "@/lib/prisma";

export function moneyValue(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100) / 100;
}

export function readCostInput(body: {
  salary?: unknown;
  entries?: unknown;
  days?: unknown;
}) {
  const salary = moneyValue(body.salary);
  const entries = parseEntries(body.entries ?? []);
  const days = parseSchedule(body.days);
  if (salary == null || salary <= 0) return { error: "Informe o salário mensal." };
  if (!entries) return { error: "Os lançamentos informados são inválidos." };
  if (!days) return { error: "A jornada informada é inválida." };
  const invalid = scheduleError(days);
  if (invalid) return { error: invalid };
  const input: LaborCostInput = { salary, entries, days };
  return { input };
}

export async function ensureScheduleSettings() {
  const existing = await prisma.laborScheduleSettings.findUnique({ where: { id: "default" } });
  if (existing) {
    const days = parseSchedule(existing.days) ?? defaultSchedule();
    return { days };
  }
  const days = defaultSchedule();
  await prisma.laborScheduleSettings.create({
    data: { id: "default", days: days as unknown as Prisma.InputJsonValue },
  });
  return { days };
}

export function costResponse(
  row: {
    id: string;
    collaboratorId: string;
    salary: number;
    entries: unknown;
    days: unknown;
    updatedAt: Date;
    collaborator: { name: string; role: string; area: string; active: boolean };
  },
) {
  const days = parseSchedule(row.days) ?? defaultSchedule();
  const entries = parseEntries(row.entries) ?? [];
  const input: LaborCostInput = {
    salary: row.salary,
    entries,
    days,
  };
  return {
    id: row.id,
    collaboratorId: row.collaboratorId,
    name: row.collaborator.name,
    role: row.collaborator.role,
    area: row.collaborator.area,
    active: row.collaborator.active,
    salary: row.salary,
    entries,
    days,
    updatedAt: row.updatedAt.toISOString(),
    summary: summarizeLaborCost(input),
  };
}
