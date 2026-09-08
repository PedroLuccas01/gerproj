import type {
  CashBalanceImportMode,
  CashCategoryYearRow,
  CashFlowType,
  CashImportPreview,
  CashImportTransaction,
  CashMonthlyRow,
  CashSummary,
  CashTotals,
  CashTransaction,
} from "@/lib/cash-types";

const MONTH_LABELS = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

type TxLike = {
  date: string;
  amount: number;
  flowType: CashFlowType;
  categoryId: string;
  categoryName: string;
};

export function computeTotals(
  openingBalance: number,
  transactions: Array<{ amount: number; flowType: CashFlowType }>,
): CashTotals {
  let totalIn = 0;
  let totalOut = 0;
  for (const tx of transactions) {
    if (tx.flowType === "in") totalIn += tx.amount;
    else totalOut += tx.amount;
  }
  const netResult = totalIn - totalOut;
  return {
    openingBalance,
    totalIn,
    totalOut,
    netResult,
    currentBalance: openingBalance + netResult,
  };
}

export function withRunningBalances(
  openingBalance: number,
  rows: Array<Omit<CashTransaction, "runningBalance">>,
): CashTransaction[] {
  let balance = openingBalance;
  return rows.map((row) => {
    if (row.flowType === "in") balance += row.amount;
    else balance -= row.amount;
    return { ...row, runningBalance: balance };
  });
}

export function buildMonthlySummary(
  year: number,
  openingBalance: number,
  transactions: TxLike[],
): CashSummary {
  const months: CashMonthlyRow[] = [];
  let accumulated = openingBalance;

  for (let month = 1; month <= 12; month += 1) {
    const monthTx = transactions.filter((tx) => {
      const d = new Date(`${tx.date}T12:00:00`);
      return d.getFullYear() === year && d.getMonth() + 1 === month;
    });
    let totalIn = 0;
    let totalOut = 0;
    for (const tx of monthTx) {
      if (tx.flowType === "in") totalIn += tx.amount;
      else totalOut += tx.amount;
    }
    const monthNet = totalIn - totalOut;
    accumulated += monthNet;
    months.push({
      month,
      label: MONTH_LABELS[month - 1],
      totalIn,
      totalOut,
      monthNet,
      accumulatedBalance: accumulated,
    });
  }

  const categoryMap = new Map<string, CashCategoryYearRow>();
  for (const tx of transactions) {
    const d = new Date(`${tx.date}T12:00:00`);
    if (d.getFullYear() !== year) continue;
    const existing = categoryMap.get(tx.categoryId) ?? {
      categoryId: tx.categoryId,
      categoryName: tx.categoryName,
      flowType: tx.flowType,
      totalIn: 0,
      totalOut: 0,
    };
    if (tx.flowType === "in") existing.totalIn += tx.amount;
    else existing.totalOut += tx.amount;
    categoryMap.set(tx.categoryId, existing);
  }

  const yearTotalIn = months.reduce((sum, m) => sum + m.totalIn, 0);
  const yearTotalOut = months.reduce((sum, m) => sum + m.totalOut, 0);

  return {
    year,
    openingBalance,
    months,
    categories: [...categoryMap.values()].sort((a, b) =>
      a.categoryName.localeCompare(b.categoryName, "pt-BR"),
    ),
    yearTotalIn,
    yearTotalOut,
  };
}

export function importTransactionKey(input: {
  date: string;
  description: string;
  amount: number;
  flowType: CashFlowType;
  categoryName: string;
}) {
  const desc = input.description.trim().toLowerCase();
  return `${input.date}|${input.flowType}|${input.amount.toFixed(2)}|${desc}|${input.categoryName.trim().toLowerCase()}`;
}

export function buildImportPreview(input: {
  hasExistingData: boolean;
  currentOpeningBalance: number;
  currentCompanyName: string;
  importedOpeningBalance: number;
  importedCompanyName: string;
  existingTransactions: Array<{
    date: string;
    description: string;
    amount: number;
    flowType: CashFlowType;
    categoryName: string;
  }>;
  importedTransactions: CashImportTransaction[];
}): CashImportPreview {
  const existingKeys = new Set(
    input.existingTransactions.map((tx) =>
      importTransactionKey({
        date: tx.date,
        description: tx.description,
        amount: tx.amount,
        flowType: tx.flowType,
        categoryName: tx.categoryName,
      }),
    ),
  );

  const transactions = input.importedTransactions.map((tx) => {
    if (tx.invalid) return tx;
    const duplicate = existingKeys.has(tx.key);
    return { ...tx, duplicate };
  });

  const validNew = transactions.filter((tx) => !tx.invalid && !tx.duplicate);
  const projectedDelta = validNew.reduce((sum, tx) => {
    return tx.flowType === "in" ? sum + tx.amount : sum - tx.amount;
  }, 0);
  const currentTotals = computeTotals(input.currentOpeningBalance, input.existingTransactions);

  function option(mode: CashBalanceImportMode) {
    let openingBalance = input.currentOpeningBalance;
    if (mode === "replace") openingBalance = input.importedOpeningBalance;
    if (mode === "sum") openingBalance = input.currentOpeningBalance + input.importedOpeningBalance;
    return {
      openingBalance,
      projectedCurrentBalance: openingBalance + currentTotals.netResult + projectedDelta,
    };
  }

  return {
    hasExistingData: input.hasExistingData,
    importedOpeningBalance: input.importedOpeningBalance,
    currentOpeningBalance: input.currentOpeningBalance,
    importedCompanyName: input.importedCompanyName,
    currentCompanyName: input.currentCompanyName,
    existingTransactionCount: input.existingTransactions.length,
    transactions,
    newTransactionCount: validNew.length,
    duplicateCount: transactions.filter((tx) => tx.duplicate).length,
    invalidCount: transactions.filter((tx) => tx.invalid).length,
    balanceOptions: {
      keep: option("keep"),
      replace: option("replace"),
      sum: option("sum"),
    },
  };
}
