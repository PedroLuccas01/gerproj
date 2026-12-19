import { prisma } from "@/lib/prisma";
import { DEFAULT_SHIFT_EXIT_MODE, isShiftExitMode, type AppSettings } from "@/lib/app-settings-shared";

const SETTINGS_ID = "default";

function mapSettings(row: { shiftExitMode: string } | null): AppSettings {
  return {
    shiftExitMode: isShiftExitMode(row?.shiftExitMode) ? row.shiftExitMode : DEFAULT_SHIFT_EXIT_MODE,
  };
}

export async function getAppSettings(): Promise<AppSettings> {
  const row = await prisma.appSettings.findUnique({ where: { id: SETTINGS_ID } });
  return mapSettings(row);
}

export async function updateAppSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const row = await prisma.appSettings.upsert({
    where: { id: SETTINGS_ID },
    create: { id: SETTINGS_ID, ...patch },
    update: patch,
  });
  return mapSettings(row);
}
