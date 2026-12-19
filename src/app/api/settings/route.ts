import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/access";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { getAppSettings, updateAppSettings } from "@/lib/app-settings";
import { isShiftExitMode } from "@/lib/app-settings-shared";
import { requireAccess } from "@/lib/session";

export async function GET() {
  try {
    await requireAccess();
    return NextResponse.json(await getAppSettings());
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const access = await requireAccess();
    requireAdmin(access);
    const body = (await request.json()) as { shiftExitMode?: unknown };
    if (body.shiftExitMode === undefined) return jsonError("Nenhuma configuração para atualizar.");
    if (!isShiftExitMode(body.shiftExitMode)) return jsonError("Opção de jornada inválida.");
    return NextResponse.json(await updateAppSettings({ shiftExitMode: body.shiftExitMode }));
  } catch (error) {
    return handleApiError(error);
  }
}
