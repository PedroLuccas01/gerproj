import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";
import { requireAccess } from "@/lib/session";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(_request: Request, { params }: Params) {
  try {
    const access = await requireAccess();
    const { id } = await params;
    const shift = await prisma.workShift.findUnique({ where: { id } });
    if (!shift) return jsonError("Jornada não encontrada.", 404);
    if (shift.endedAt) return jsonError("Esta jornada já foi finalizada.");
    if (shift.collaboratorId !== access.collaboratorId) {
      return jsonError("Só quem iniciou a jornada pode finalizá-la.", 403);
    }
    const updated = await prisma.workShift.update({
      where: { id },
      data: { endedAt: new Date() },
    });
    return NextResponse.json({
      id: updated.id,
      projectId: updated.projectId,
      endedAt: updated.endedAt?.toISOString() ?? null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
