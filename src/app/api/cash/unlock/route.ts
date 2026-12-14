import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { canAccessCash } from "@/lib/cash-access-shared";
import {
  clearCashUnlock,
  isCashUnlocked,
  setCashUnlock,
} from "@/lib/cash-unlock";
import { prisma } from "@/lib/prisma";
import { requireAccess } from "@/lib/session";

export async function GET() {
  try {
    const access = await requireAccess();
    if (!canAccessCash(access)) return jsonError("Sem permissão.", 403);
    return NextResponse.json({ unlocked: await isCashUnlocked(access.id) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await requireAccess();
    if (!canAccessCash(access)) return jsonError("Sem permissão.", 403);

    const body = (await request.json()) as { password?: string };
    const password = body.password ?? "";
    if (!password) return jsonError("Informe sua senha.");

    const user = await prisma.user.findUnique({ where: { id: access.id } });
    if (!user) return jsonError("Usuário não encontrado.", 404);
    if (!(await bcrypt.compare(password, user.passwordHash))) {
      return jsonError("Senha incorreta.", 401);
    }

    const unlockToken = await setCashUnlock(access.id);
    return NextResponse.json({ unlocked: true, unlockToken });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE() {
  try {
    const access = await requireAccess();
    if (!canAccessCash(access)) return jsonError("Sem permissão.", 403);
    await clearCashUnlock();
    return NextResponse.json({ unlocked: false });
  } catch (error) {
    return handleApiError(error);
  }
}
