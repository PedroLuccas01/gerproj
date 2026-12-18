import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/access";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { parseSchedule, scheduleError } from "@/lib/labor-cost";
import { prisma } from "@/lib/prisma";
import { requireAccess } from "@/lib/session";

export async function PUT(request: Request) {
  try {
    const access = await requireAccess();
    requireAdmin(access);
    const body = (await request.json()) as { days?: unknown };
    const days = parseSchedule(body.days);
    if (!days) return jsonError("A jornada informada é inválida.");
    const invalid = scheduleError(days);
    if (invalid) return jsonError(invalid);

    const saved = await prisma.laborScheduleSettings.upsert({
      where: { id: "default" },
      create: { id: "default", days: days as unknown as Prisma.InputJsonValue },
      update: { days: days as unknown as Prisma.InputJsonValue },
    });
    return NextResponse.json({ days: parseSchedule(saved.days) });
  } catch (error) {
    return handleApiError(error);
  }
}
