import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";
import { requireAccess } from "@/lib/session";
import { applySiteExit, readDeviceTime, readUtcOffset } from "@/lib/shift-auto-end";

export async function POST(request: Request) {
  try {
    const access = await requireAccess();
    if (!access.collaboratorId) {
      return jsonError("Seu usuário não está vinculado a um colaborador.");
    }
    const body = (await request.json()) as { clientId?: string; exitedAt?: string; utcOffset?: unknown };
    const clientId = body.clientId?.trim() ?? "";
    if (!clientId) return jsonError("Informe a empresa.");
    const client = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true } });
    if (!client) return jsonError("Empresa não encontrada.", 404);

    const result = await applySiteExit({
      collaboratorId: access.collaboratorId,
      clientId,
      exitedAt: readDeviceTime(body.exitedAt),
      utcOffsetMinutes: readUtcOffset(body.utcOffset),
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
