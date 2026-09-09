import { computeTotals, withRunningBalances } from "@/lib/cash-calculations";
import {
  CASH_TRANSACTION_INCLUDE,
  mapCashCategory,
  mapCashPaymentMethod,
  mapCashSettings,
  mapCashTransaction,
} from "@/lib/cash-mappers";
import { deleteCommentAttachment } from "@/lib/comment-blob";
import { DEFAULT_CASH_CATEGORIES, DEFAULT_PAYMENT_METHODS, ensureCashSeed } from "@/lib/cash-seed";
import type { CashBalanceImportMode, CashFlowType, CashImportTransaction, CashState } from "@/lib/cash-types";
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

function categoryKey(name: string) {
  return name.trim().toLowerCase();
}

function methodKey(name: string) {
  return name.trim().toLowerCase();
}

export async function importCashTransactions(input: {
  balanceMode: CashBalanceImportMode;
  useImportedCompanyName: boolean;
  importedOpeningBalance: number;
  importedCompanyName: string;
  transactions: CashImportTransaction[];
}) {
  const toImport = input.transactions.filter((tx) => !tx.invalid && !tx.duplicate);
  if (toImport.length === 0) {
    throw new Error("IMPORT_Nenhum lançamento válido para importar.");
  }

  return prisma.$transaction(
    async (tx) => {
      const settings = await tx.cashSettings.findUniqueOrThrow({ where: { id: "default" } });
      let openingBalance = settings.openingBalance;
      if (input.balanceMode === "replace") openingBalance = input.importedOpeningBalance;
      if (input.balanceMode === "sum") {
        openingBalance = settings.openingBalance + input.importedOpeningBalance;
      }

      const companyName =
        input.useImportedCompanyName && input.importedCompanyName.trim()
          ? input.importedCompanyName.trim()
          : settings.companyName;

      const [categories, methods] = await Promise.all([
        tx.cashCategory.findMany(),
        tx.cashPaymentMethod.findMany(),
      ]);

      const categoryByKey = new Map(categories.map((item) => [categoryKey(item.name), item]));
      const methodByKey = new Map(methods.map((item) => [methodKey(item.name), item]));
      let categorySort = categories.length;
      let methodSort = methods.length;

      const resolveCategoryId = async (name: string, flowType: CashFlowType) => {
        const normalized = name.trim();
        if (!normalized) return null;
        const key = categoryKey(normalized);
        const existing = categoryByKey.get(key);
        if (existing) return existing.id;

        const created = await tx.cashCategory.create({
          data: { name: normalized, flowType, sortOrder: categorySort },
        });
        categorySort += 1;
        categoryByKey.set(key, created);
        return created.id;
      };

      const resolveMethodId = async (name: string) => {
        const normalized = name.trim();
        if (normalized) {
          const key = methodKey(normalized);
          const existing = methodByKey.get(key);
          if (existing) return existing.id;

          const created = await tx.cashPaymentMethod.create({
            data: { name: normalized, sortOrder: methodSort },
          });
          methodSort += 1;
          methodByKey.set(key, created);
          return created.id;
        }

        const fallback = methods[0] ?? [...methodByKey.values()][0];
        return fallback?.id ?? null;
      };

      const rows: Array<{
        date: Date;
        description: string;
        categoryId: string;
        paymentMethodId: string;
        documentRef: string;
        amount: number;
        flowType: CashFlowType;
      }> = [];

      for (const row of toImport) {
        const categoryId = await resolveCategoryId(row.categoryName, row.flowType);
        const paymentMethodId = await resolveMethodId(row.paymentMethodName);
        if (!categoryId || !paymentMethodId) continue;

        const parsedDate = new Date(`${row.date}T12:00:00.000Z`);
        if (Number.isNaN(parsedDate.getTime())) continue;

        rows.push({
          date: parsedDate,
          description: row.description,
          categoryId,
          paymentMethodId,
          documentRef: row.documentRef,
          amount: row.amount,
          flowType: row.flowType,
        });
      }

      if (rows.length === 0) {
        throw new Error("IMPORT_Nenhum lançamento válido para importar.");
      }

      await tx.cashTransaction.createMany({ data: rows });
      await tx.cashSettings.update({
        where: { id: "default" },
        data: { openingBalance, companyName },
      });

      return rows.length;
    },
    { maxWait: 10_000, timeout: 60_000 },
  );
}

export async function resetCashData() {
  const attachments = await prisma.cashTransactionAttachment.findMany({
    select: { pathname: true },
  });
  for (const { pathname } of attachments) {
    await deleteCommentAttachment(pathname);
  }

  await prisma.$transaction(async (tx) => {
    await tx.cashTransaction.deleteMany();
    await tx.cashCategory.deleteMany();
    await tx.cashPaymentMethod.deleteMany();
    await tx.cashSettings.upsert({
      where: { id: "default" },
      create: { id: "default", openingBalance: 0, companyName: "" },
      update: { openingBalance: 0, companyName: "" },
    });
    await tx.cashCategory.createMany({
      data: DEFAULT_CASH_CATEGORIES.map((item, index) => ({
        name: item.name,
        flowType: item.flowType,
        sortOrder: index,
      })),
    });
    await tx.cashPaymentMethod.createMany({
      data: DEFAULT_PAYMENT_METHODS.map((name, index) => ({
        name,
        sortOrder: index,
      })),
    });
  });
}
