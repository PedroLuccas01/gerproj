import { getAppSettings } from "@/lib/app-settings";
import { prisma } from "@/lib/prisma";

/** Fuso da empresa (Manaus, UTC-4) quando o aparelho não informa o dele. */
const DEFAULT_UTC_OFFSET_MINUTES = 240;
const MAX_CLOCK_SKEW_MS = 5 * 60_000;
const MAX_BACKDATE_MS = 12 * 3_600_000;

/**
 * Próxima meia-noite local após `date`.
 * `offsetMinutes` segue `Date#getTimezoneOffset` (positivo a oeste de UTC: Manaus = 240).
 */
export function localMidnightAfter(date: Date, offsetMinutes: number) {
  const local = new Date(date.getTime() - offsetMinutes * 60_000);
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1);
  return new Date(midnight + offsetMinutes * 60_000);
}

export function readUtcOffset(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && Math.abs(value) <= 14 * 60
    ? value
    : DEFAULT_UTC_OFFSET_MINUTES;
}

/** Horário enviado pelo aparelho (pode chegar atrasado sem rede); fora da janela usa agora. */
export function readDeviceTime(value: unknown, now = Date.now()) {
  const sent = typeof value === "string" ? new Date(value).getTime() : NaN;
  return new Date(
    Number.isFinite(sent) && sent <= now + MAX_CLOCK_SKEW_MS && sent >= now - MAX_BACKDATE_MS
      ? Math.min(sent, now)
      : now,
  );
}

/** Encerra jornadas que passaram do horário de encerramento automático (virada do dia). */
export async function closeExpiredShifts() {
  await prisma.$executeRaw`
    UPDATE "WorkShift"
    SET "endedAt" = "autoEndAt", "endReason" = 'midnight'
    WHERE "endedAt" IS NULL AND "autoEndAt" IS NOT NULL AND "autoEndAt" <= NOW()
  `;
}

async function findOpenShiftAt(collaboratorId: string, clientId: string) {
  return prisma.workShift.findFirst({
    where: { collaboratorId, endedAt: null, project: { clientId } },
    include: { project: { select: { name: true } } },
    orderBy: { startedAt: "desc" },
  });
}

export type SiteExitResult =
  | { action: "none" }
  | { action: "ended"; shiftId: string; projectName: string; endedAt: string; reason: "site_exit" | "midnight" }
  | { action: "marked"; shiftId: string; projectName: string; exitedAt: string; autoEndAt: string };

/** Aplica a configuração "Jornada de trabalho" quando o colaborador sai do raio da empresa. */
export async function applySiteExit(input: {
  collaboratorId: string;
  clientId: string;
  exitedAt: Date;
  utcOffsetMinutes: number;
}): Promise<SiteExitResult> {
  await closeExpiredShifts();
  const shift = await findOpenShiftAt(input.collaboratorId, input.clientId);
  if (!shift || input.exitedAt.getTime() <= shift.startedAt.getTime()) return { action: "none" };

  const { shiftExitMode } = await getAppSettings();
  if (shiftExitMode === "end_on_exit") {
    const updated = await prisma.workShift.update({
      where: { id: shift.id },
      data: { endedAt: input.exitedAt, exitedAt: input.exitedAt, autoEndAt: null, endReason: "site_exit" },
    });
    return {
      action: "ended",
      shiftId: shift.id,
      projectName: shift.project.name,
      endedAt: (updated.endedAt ?? input.exitedAt).toISOString(),
      reason: "site_exit",
    };
  }

  const autoEndAt = localMidnightAfter(input.exitedAt, input.utcOffsetMinutes);
  if (autoEndAt.getTime() <= Date.now()) {
    await prisma.workShift.update({
      where: { id: shift.id },
      data: { endedAt: autoEndAt, exitedAt: input.exitedAt, autoEndAt, endReason: "midnight" },
    });
    return {
      action: "ended",
      shiftId: shift.id,
      projectName: shift.project.name,
      endedAt: autoEndAt.toISOString(),
      reason: "midnight",
    };
  }
  await prisma.workShift.update({
    where: { id: shift.id },
    data: { exitedAt: input.exitedAt, autoEndAt },
  });
  return {
    action: "marked",
    shiftId: shift.id,
    projectName: shift.project.name,
    exitedAt: input.exitedAt.toISOString(),
    autoEndAt: autoEndAt.toISOString(),
  };
}

/** Voltou ao raio antes da virada do dia: a jornada segue normalmente. */
export async function clearSiteExit(input: { collaboratorId: string; clientId: string; arrivedAt: Date }) {
  await closeExpiredShifts();
  const shift = await findOpenShiftAt(input.collaboratorId, input.clientId);
  if (!shift?.exitedAt || shift.exitedAt.getTime() > input.arrivedAt.getTime()) return;
  await prisma.workShift.update({
    where: { id: shift.id },
    data: { exitedAt: null, autoEndAt: null },
  });
}
