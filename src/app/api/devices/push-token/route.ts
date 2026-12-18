import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";
import { requireAccess } from "@/lib/session";

function isExpoPushToken(token: string) {
  return /^Expo(nent)?PushToken\[.+]$/.test(token);
}

export async function POST(request: Request) {
  try {
    const access = await requireAccess();
    const body = (await request.json()) as {
      token?: string;
      platform?: string;
      deviceName?: string;
    };

    const token = body.token?.trim() ?? "";
    if (!token || !isExpoPushToken(token)) {
      return jsonError("Token de push inválido.");
    }

    const platform = (body.platform ?? "android").trim().toLowerCase() || "android";
    const deviceName = (body.deviceName ?? "").trim().slice(0, 120);

    const row = await prisma.devicePushToken.upsert({
      where: { token },
      create: {
        userId: access.id,
        collaboratorId: access.collaboratorId,
        token,
        platform,
        deviceName,
      },
      update: {
        userId: access.id,
        collaboratorId: access.collaboratorId,
        platform,
        deviceName,
      },
    });

    return NextResponse.json({ ok: true, id: row.id });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const access = await requireAccess();
    const body = (await request.json().catch(() => ({}))) as { token?: string };
    const token = body.token?.trim();

    if (token) {
      await prisma.devicePushToken.deleteMany({
        where: { userId: access.id, token },
      });
    } else {
      await prisma.devicePushToken.deleteMany({
        where: { userId: access.id },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
