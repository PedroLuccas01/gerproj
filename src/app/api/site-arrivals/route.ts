import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";
import { requireAccess } from "@/lib/session";
import { clearSiteExit, readDeviceTime } from "@/lib/shift-auto-end";

const DEDUPE_MS = 30 * 60_000;

export async function POST(request: Request) {
  try {
    const access = await requireAccess();
    if (!access.collaboratorId) {
      return jsonError("Seu usuário não está vinculado a um colaborador.");
    }
    const body = (await request.json()) as { clientId?: string; arrivedAt?: string };
    const clientId = body.clientId?.trim() ?? "";
    if (!clientId) return jsonError("Informe a empresa.");
    const client = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true } });
    if (!client) return jsonError("Empresa não encontrada.", 404);

    const arrivedAt = readDeviceTime(body.arrivedAt);
    await clearSiteExit({ collaboratorId: access.collaboratorId, clientId, arrivedAt });

    const recent = await prisma.siteArrival.findFirst({
      where: {
        collaboratorId: access.collaboratorId,
        clientId,
        arrivedAt: { gte: new Date(arrivedAt.getTime() - DEDUPE_MS), lte: new Date(arrivedAt.getTime() + DEDUPE_MS) },
      },
      orderBy: { arrivedAt: "asc" },
    });
    if (recent) {
      return NextResponse.json({ id: recent.id, arrivedAt: recent.arrivedAt.toISOString(), duplicate: true });
    }

    const created = await prisma.siteArrival.create({
      data: { collaboratorId: access.collaboratorId, clientId, arrivedAt },
    });
    return NextResponse.json({ id: created.id, arrivedAt: created.arrivedAt.toISOString() });
  } catch (error) {
    return handleApiError(error);
  }
}
