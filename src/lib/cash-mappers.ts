import type {
  CashAttachment,
  CashCategory,
  CashPaymentMethod,
  CashSettings,
  CashTransaction,
} from "@/lib/cash-types";
import type {
  CashCategory as CashCategoryRow,
  CashPaymentMethod as CashPaymentMethodRow,
  CashSettings as CashSettingsRow,
  CashTransaction as CashTransactionRow,
  CashTransactionAttachment,
} from "@prisma/client";

type TransactionWithRelations = CashTransactionRow & {
  category: CashCategoryRow;
  paymentMethod: CashPaymentMethodRow;
  attachments: CashTransactionAttachment[];
};

export function mapCashSettings(row: CashSettingsRow): CashSettings {
  return {
    companyName: row.companyName,
    openingBalance: row.openingBalance,
  };
}

export function mapCashCategory(row: CashCategoryRow): CashCategory {
  return {
    id: row.id,
    name: row.name,
    flowType: row.flowType,
    active: row.active,
    sortOrder: row.sortOrder,
  };
}

export function mapCashPaymentMethod(row: CashPaymentMethodRow): CashPaymentMethod {
  return {
    id: row.id,
    name: row.name,
    active: row.active,
    sortOrder: row.sortOrder,
  };
}

export function mapCashAttachment(row: CashTransactionAttachment): CashAttachment {
  return {
    id: row.id,
    url: row.url,
    pathname: row.pathname,
    name: row.name,
    mime: row.mime,
    size: row.size,
    sortOrder: row.sortOrder,
  };
}

export function mapCashTransaction(row: TransactionWithRelations, runningBalance = 0): CashTransaction {
  return {
    id: row.id,
    date: row.date.toISOString().slice(0, 10),
    description: row.description,
    categoryId: row.categoryId,
    categoryName: row.category.name,
    paymentMethodId: row.paymentMethodId,
    paymentMethodName: row.paymentMethod.name,
    documentRef: row.documentRef,
    amount: row.amount,
    flowType: row.flowType,
    runningBalance,
    attachments: row.attachments
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(mapCashAttachment),
    createdAt: row.createdAt.toISOString(),
  };
}

export const CASH_TRANSACTION_INCLUDE = {
  category: true,
  paymentMethod: true,
  attachments: { orderBy: { sortOrder: "asc" as const } },
};
