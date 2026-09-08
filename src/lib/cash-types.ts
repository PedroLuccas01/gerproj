export type CashFlowType = "in" | "out";

export type CashSettings = {
  companyName: string;
  openingBalance: number;
};

export type CashCategory = {
  id: string;
  name: string;
  flowType: CashFlowType;
  active: boolean;
  sortOrder: number;
};

export type CashPaymentMethod = {
  id: string;
  name: string;
  active: boolean;
  sortOrder: number;
};

export type CashAttachment = {
  id: string;
  url: string;
  pathname: string;
  name: string;
  mime: string;
  size: number;
  sortOrder: number;
};

export type CashTransaction = {
  id: string;
  date: string;
  description: string;
  categoryId: string;
  categoryName: string;
  paymentMethodId: string;
  paymentMethodName: string;
  documentRef: string;
  amount: number;
  flowType: CashFlowType;
  runningBalance: number;
  attachments: CashAttachment[];
  createdAt: string;
};

export type CashTotals = {
  openingBalance: number;
  totalIn: number;
  totalOut: number;
  netResult: number;
  currentBalance: number;
};

export type CashTransactionDraft = {
  date: string;
  description: string;
  categoryId: string;
  paymentMethodId: string;
  documentRef: string;
  amount: number;
  flowType: CashFlowType;
};

export type CashMonthlyRow = {
  month: number;
  label: string;
  totalIn: number;
  totalOut: number;
  monthNet: number;
  accumulatedBalance: number;
};

export type CashCategoryYearRow = {
  categoryId: string;
  categoryName: string;
  flowType: CashFlowType;
  totalIn: number;
  totalOut: number;
};

export type CashSummary = {
  year: number;
  openingBalance: number;
  months: CashMonthlyRow[];
  categories: CashCategoryYearRow[];
  yearTotalIn: number;
  yearTotalOut: number;
};

export type CashImportTransaction = {
  key: string;
  date: string;
  description: string;
  categoryName: string;
  paymentMethodName: string;
  documentRef: string;
  amount: number;
  flowType: CashFlowType;
  duplicate: boolean;
  invalid: boolean;
  invalidReason?: string;
};

export type CashBalanceImportMode = "keep" | "replace" | "sum";

export type CashImportPreview = {
  hasExistingData: boolean;
  importedOpeningBalance: number;
  currentOpeningBalance: number;
  importedCompanyName: string;
  currentCompanyName: string;
  existingTransactionCount: number;
  transactions: CashImportTransaction[];
  newTransactionCount: number;
  duplicateCount: number;
  invalidCount: number;
  balanceOptions: Record<
    CashBalanceImportMode,
    { openingBalance: number; projectedCurrentBalance: number }
  >;
};

export type CashState = {
  settings: CashSettings;
  categories: CashCategory[];
  paymentMethods: CashPaymentMethod[];
  transactions: CashTransaction[];
  totals: CashTotals;
};
