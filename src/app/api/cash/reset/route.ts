import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/access";
import { cashResetAudit, recordAudit, toAuditActor } from "@/lib/audit";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { requireCashAdmin } from "@/lib/cash-access";
import { resetCashData } from "@/lib/cash-service";
import { prisma } from "@/lib/prisma";
import { requireAccess } from "@/lib/session";

export const CASH_RESET_CONFIRM = "ZERAR REGISTROS CAIXA";

export async function POST(request: Request) {
  try {
    const access = await requireAccess();
    requireAdmin(access);
    await requireCashAdmin();

    const body = (await request.json().catch(() => ({}))) as {
      password?: string;
      confirm?: string;
    };
    if (body.confirm !== CASH_RESET_CONFIRM) {
      return jsonError(`Confirme com { "confirm": "${CASH_RESET_CONFIRM}" }.`);
    }

    const password = body.password?.trim() ?? "";
    if (!password) return jsonError("Informe sua senha para zerar os registros.");

    const user = await prisma.user.findUnique({ where: { id: access.id } });
    if (!user) return jsonError("Usuário não encontrado.", 404);
    if (!(await bcrypt.compare(password, user.passwordHash))) {
      return jsonError("Senha incorreta.", 401);
    }

    const [transactionCount, attachmentCount, settings] = await Promise.all([
      prisma.cashTransaction.count(),
      prisma.cashTransactionAttachment.count(),
      prisma.cashSettings.findUnique({ where: { id: "default" } }),
    ]);

    await resetCashData();
    await recordAudit(
      cashResetAudit({
        actor: toAuditActor(access),
        transactionCount,
        attachmentCount,
        openingBalance: settings?.openingBalance ?? 0,
        companyName: settings?.companyName ?? "",
      }),
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
