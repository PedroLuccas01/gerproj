import { computeTotals, withRunningBalances } from "@/lib/cash-calculations";
import {
  CASH_TRANSACTION_INCLUDE,
  mapCashCategory,
  mapCashPaymentMethod,
  mapCashSettings,
  mapCashTransaction,
} from "@/lib/cash-mappers";
import { ensureCashSeed } from "@/lib/cash-seed";
import type { CashState } from "@/lib/cash-types";
import { prisma } from "@/lib/prisma";

export async function loadCashState(): Promise<CashState> {
  await ensureCashSeed();

  const [settingsRow, categories, paymentMethods, transactions] = await Promise.all([
    prisma.cashSettings.findUniqueOrThrow({ where: { id: "default" } }),
    prisma.cashCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.cashPaymentMethod.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.cashTransaction.findMany({
      include: CASH_TRANSACTION_INCLUDE,
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    }),
  ]);

  const settings = mapCashSettings(settingsRow);
  const mapped = transactions.map((row) => {
    const { runningBalance: _ignored, ...base } = mapCashTransaction(row, 0);
    return base;
  });
  const withBalance = withRunningBalances(settings.openingBalance, mapped);
  const totals = computeTotals(settings.openingBalance, withBalance);

  return {
    settings,
    categories: categories.map(mapCashCategory),
    paymentMethods: paymentMethods.map(mapCashPaymentMethod),
    transactions: withBalance,
    totals,
  };
}

export async function resolveCategoryId(name: string, flowType: "in" | "out") {
  const normalized = name.trim();
  if (!normalized) return null;
  const existing = await prisma.cashCategory.findFirst({
    where: { name: { equals: normalized, mode: "insensitive" } },
  });
  if (existing) return existing.id;
  const created = await prisma.cashCategory.create({
    data: {
      name: normalized,
      flowType,
      sortOrder: await prisma.cashCategory.count(),
    },
  });
  return created.id;
}

export async function resolvePaymentMethodId(name: string) {
  const normalized = name.trim();
  if (!normalized) {
    const fallback = await prisma.cashPaymentMethod.findFirst({ orderBy: { sortOrder: "asc" } });
    return fallback?.id ?? null;
  }
  const existing = await prisma.cashPaymentMethod.findFirst({
    where: { name: { equals: normalized, mode: "insensitive" } },
  });
  if (existing) return existing.id;
  const created = await prisma.cashPaymentMethod.create({
    data: {
      name: normalized,
      sortOrder: await prisma.cashPaymentMethod.count(),
    },
  });
  return created.id;
}
