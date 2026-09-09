import * as XLSX from "xlsx";
import type { CashFlowType, CashImportTransaction, CashState } from "@/lib/cash-types";
import { importTransactionKey } from "@/lib/cash-calculations";
import { DEFAULT_CASH_CATEGORIES, DEFAULT_PAYMENT_METHODS } from "@/lib/cash-seed";

const SHEET_LAUNCHES = "Lançamentos";
const SHEET_SUMMARY = "Resumo mensal";
const SHEET_LISTS = "Listas";

function cellValue(sheet: XLSX.WorkSheet, address: string): unknown {
  return sheet[address]?.v;
}

function isValidCalendarDate(year: number, month: number, day: number) {
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function toIsoDate(year: number, month: number, day: number) {
  if (!isValidCalendarDate(year, month, day)) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseExcelDate(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (!parsed) return null;
    return toIsoDate(parsed.y, parsed.m, parsed.d);
  }
  const raw = String(value).trim();
  const br = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (br) {
    const day = Number(br[1]);
    const month = Number(br[2]);
    const year = Number(br[3]);
    return toIsoDate(year, month, day);
  }
  const brShort = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/);
  if (brShort) {
    const day = Number(brShort[1]);
    const month = Number(brShort[2]);
    let year = Number(brShort[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    return toIsoDate(year, month, day);
  }
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    return toIsoDate(year, month, day);
  }
  const date = new Date(raw);
  if (!Number.isNaN(date.getTime())) {
    return toIsoDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  }
  return null;
}

function parseExcelAmount(value: unknown): number {
  if (value == null || value === "") return 0;
  if (typeof value === "number") return value;
  const raw = String(value).replace(/[R$\s]/g, "").trim();
  if (!raw) return 0;
  const normalized = raw.includes(",")
    ? raw.replace(/\./g, "").replace(",", ".")
    : raw.replace(/,/g, "");
  const n = Number(normalized);
  return Number.isFinite(n) ? n : 0;
}

function normalizeName(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export type ParsedCashWorkbook = {
  openingBalance: number;
  companyName: string;
  summaryYear: number;
  transactions: CashImportTransaction[];
  categories: string[];
  paymentMethods: string[];
};

export function parseCashWorkbook(buffer: ArrayBuffer): ParsedCashWorkbook {
  const wb = XLSX.read(buffer, { type: "array", cellDates: false });
  const launches = wb.Sheets[SHEET_LAUNCHES];
  if (!launches) throw new Error("A planilha deve conter a aba \"Lançamentos\".");

  const openingBalance = parseExcelAmount(cellValue(launches, "C3"));
  const companyCell = cellValue(launches, "E3") ?? cellValue(launches, "F3");
  const companyName = companyCell != null ? String(companyCell).trim() : "";

  const summarySheet = wb.Sheets[SHEET_SUMMARY];
  const summaryYearRaw = summarySheet ? cellValue(summarySheet, "B3") : new Date().getFullYear();
  const summaryYear =
    typeof summaryYearRaw === "number"
      ? summaryYearRaw
      : Number(String(summaryYearRaw).trim()) || new Date().getFullYear();

  const transactions: CashImportTransaction[] = [];
  for (let row = 8; row <= 207; row += 1) {
    const date = parseExcelDate(cellValue(launches, `A${row}`));
    const description = String(cellValue(launches, `B${row}`) ?? "").trim();
    const categoryName = normalizeName(String(cellValue(launches, `C${row}`) ?? ""));
    const paymentMethodName = normalizeName(String(cellValue(launches, `D${row}`) ?? ""));
    const documentRef = String(cellValue(launches, `E${row}`) ?? "").trim();
    const amountIn = parseExcelAmount(cellValue(launches, `F${row}`));
    const amountOut = parseExcelAmount(cellValue(launches, `G${row}`));

    if (!date && !description && amountIn === 0 && amountOut === 0) continue;

    let invalid = false;
    let invalidReason: string | undefined;
    let flowType: CashFlowType = "in";
    let amount = 0;

    if (!date) {
      invalid = true;
      invalidReason = "Data inválida ou ausente";
    } else if (amountIn > 0 && amountOut > 0) {
      invalid = true;
      invalidReason = "Entrada e saída preenchidas na mesma linha";
    } else if (amountIn <= 0 && amountOut <= 0) {
      invalid = true;
      invalidReason = "Informe entrada ou saída";
    } else if (amountIn > 0) {
      flowType = "in";
      amount = amountIn;
    } else {
      flowType = "out";
      amount = amountOut;
    }

    if (!categoryName && !invalid) {
      invalid = true;
      invalidReason = "Categoria obrigatória";
    }

    const key = importTransactionKey({
      date: date ?? "",
      description,
      amount,
      flowType,
      categoryName: categoryName || "—",
    });

    transactions.push({
      key,
      date: date ?? "",
      description,
      categoryName,
      paymentMethodName,
      documentRef,
      amount,
      flowType,
      duplicate: false,
      invalid,
      invalidReason,
    });
  }

  const listsSheet = wb.Sheets[SHEET_LISTS];
  const categories: string[] = [];
  const paymentMethods: string[] = [];
  if (listsSheet) {
    for (let row = 2; row <= 30; row += 1) {
      const category = normalizeName(String(cellValue(listsSheet, `A${row}`) ?? ""));
      if (category) categories.push(category);
      const method = normalizeName(String(cellValue(listsSheet, `B${row}`) ?? ""));
      if (method) paymentMethods.push(method);
    }
  }

  return {
    openingBalance,
    companyName,
    summaryYear,
    transactions,
    categories,
    paymentMethods,
  };
}

export function buildCashWorkbook(state: CashState, year: number) {
  const wb = XLSX.utils.book_new();

  const launchRows: unknown[][] = [];
  launchRows[0] = [];
  launchRows[2] = ["", "", "SALDO INICIAL", "", "EMPRESA", state.settings.companyName];
  launchRows[3] = ["SALDO ATUAL", "", "ENTRADAS", "", "SAÍDAS", "", "RESULTADO"];
  launchRows[4] = [
    state.totals.currentBalance,
    "",
    state.totals.totalIn,
    "",
    state.totals.totalOut,
    "",
    state.totals.netResult,
  ];
  launchRows[6] = [
    "Data",
    "Descrição",
    "Categoria",
    "Forma de pgto.",
    "Documento/NF",
    "Entrada",
    "Saída",
    "Saldo",
  ];

  state.transactions.forEach((tx, index) => {
    const rowIndex = 7 + index;
    launchRows[rowIndex] = [
      tx.date.split("-").reverse().join("/"),
      tx.description,
      tx.categoryName,
      tx.paymentMethodName,
      tx.documentRef,
      tx.flowType === "in" ? tx.amount : "",
      tx.flowType === "out" ? tx.amount : "",
      tx.runningBalance,
    ];
  });

  const launchesSheet = XLSX.utils.aoa_to_sheet(launchRows);
  launchesSheet["C3"] = { t: "n", v: state.settings.openingBalance };
  launchesSheet["E3"] = { t: "s", v: state.settings.companyName };
  XLSX.utils.book_append_sheet(wb, launchesSheet, SHEET_LAUNCHES);

  const summaryRows: unknown[][] = [];
  summaryRows[1] = ["Ano", year];
  summaryRows[3] = ["Mês", "Entradas", "Saídas", "Saldo do mês", "Saldo acumulado"];
  const monthLabels = [
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
  ];
  for (let i = 0; i < 12; i += 1) {
    const rowNum = 5 + i;
    summaryRows[rowNum - 1] = [
      monthLabels[i],
      "",
      "",
      "",
      "",
    ];
  }
  summaryRows[19] = ["Por categoria (no ano)"];
  summaryRows[20] = ["Categoria", "Entradas", "Saídas"];
  const categories = state.categories.length
    ? state.categories
    : DEFAULT_CASH_CATEGORIES.map((c, i) => ({
        id: String(i),
        name: c.name,
        flowType: c.flowType,
        active: true,
        sortOrder: i,
      }));
  categories.forEach((cat, index) => {
    summaryRows[21 + index] = [cat.name, 0, 0];
  });

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet["B3"] = { t: "n", v: year };
  XLSX.utils.book_append_sheet(wb, summarySheet, SHEET_SUMMARY);

  const listRows: unknown[][] = [["Categorias", "Formas de pagamento"]];
  const maxList = Math.max(categories.length, state.paymentMethods.length, DEFAULT_PAYMENT_METHODS.length);
  for (let i = 0; i < maxList; i += 1) {
    listRows.push([
      categories[i]?.name ?? DEFAULT_CASH_CATEGORIES[i]?.name ?? "",
      state.paymentMethods[i]?.name ?? DEFAULT_PAYMENT_METHODS[i] ?? "",
    ]);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(listRows), SHEET_LISTS);

  return wb;
}

export function cashWorkbookToBuffer(wb: XLSX.WorkBook) {
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

export function triggerCashDownload(buffer: ArrayBuffer, filename: string) {
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
