import * as XLSX from "xlsx";
import { buildMonthlySummary } from "@/lib/cash-calculations";
import type { CashCategoryYearRow, CashMonthlyRow, CashState } from "@/lib/cash-types";
import { formatBRL } from "@/lib/format";

const MONTH_NAMES = [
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

export type CashSummaryReport = {
  year: number;
  from: number;
  to: number;
  companyName: string;
  openingBalance: number;
  months: CashMonthlyRow[];
  categories: CashCategoryYearRow[];
  totalIn: number;
  totalOut: number;
  net: number;
  closingBalance: number;
};

function monthOf(date: string) {
  return Number(date.slice(5, 7));
}

export function buildCashSummaryReport(state: CashState, year: number, from: number, to: number): CashSummaryReport {
  const summary = buildMonthlySummary(
    year,
    state.settings.openingBalance,
    state.transactions.map((tx) => ({
      date: tx.date,
      amount: tx.amount,
      flowType: tx.flowType,
      categoryId: tx.categoryId,
      categoryName: tx.categoryName,
    })),
  );
  const months = summary.months.filter((month) => month.month >= from && month.month <= to);
  const totalIn = months.reduce((sum, month) => sum + month.totalIn, 0);
  const totalOut = months.reduce((sum, month) => sum + month.totalOut, 0);

  const categoryMap = new Map<string, CashCategoryYearRow>();
  for (const tx of state.transactions) {
    if (Number(tx.date.slice(0, 4)) !== year) continue;
    const month = monthOf(tx.date);
    if (month < from || month > to) continue;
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

  const before = summary.months.filter((month) => month.month < from);
  const openingOfPeriod = before.length ? before[before.length - 1].accumulatedBalance : state.settings.openingBalance;
  const closingBalance = months.length ? months[months.length - 1].accumulatedBalance : openingOfPeriod;

  return {
    year,
    from,
    to,
    companyName: state.settings.companyName,
    openingBalance: openingOfPeriod,
    months,
    categories: [...categoryMap.values()].sort((a, b) => a.categoryName.localeCompare(b.categoryName, "pt-BR")),
    totalIn,
    totalOut,
    net: totalIn - totalOut,
    closingBalance,
  };
}

export function cashSummaryPeriodLabel(report: CashSummaryReport) {
  if (report.from === 1 && report.to === 12) return `Ano ${report.year}`;
  if (report.from === report.to) return `${MONTH_NAMES[report.from - 1]} de ${report.year}`;
  return `${MONTH_NAMES[report.from - 1]} a ${MONTH_NAMES[report.to - 1]} de ${report.year}`;
}

export function cashSummaryFileBase(report: CashSummaryReport) {
  const pad = (month: number) => String(month).padStart(2, "0");
  return `resumo-caixa-${report.year}-${pad(report.from)}-${pad(report.to)}`;
}

function money(value: number) {
  return `R$ ${formatBRL(value)}`;
}

export async function cashSummaryPdf(report: CashSummaryReport) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const generated = new Date().toLocaleString("pt-BR", { timeZone: "America/Manaus" });

  doc.setFontSize(16);
  doc.text("Resumo do caixa", 14, 16);
  doc.setFontSize(10);
  doc.text(report.companyName.trim() || "Empresa não informada", 14, 23);
  doc.text(cashSummaryPeriodLabel(report), 14, 28);
  doc.setFontSize(8);
  doc.text(`Gerado em ${generated}`, 14, 33);

  autoTable(doc, {
    startY: 38,
    head: [["Saldo inicial", "Entradas", "Saídas", "Resultado", "Saldo final"]],
    body: [[
      money(report.openingBalance),
      money(report.totalIn),
      money(report.totalOut),
      money(report.net),
      money(report.closingBalance),
    ]],
    styles: { fontSize: 8, cellPadding: 2, halign: "right" },
    headStyles: { fillColor: [22, 58, 95], textColor: 255, halign: "right" },
  });

  const afterTotals = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 52;
  autoTable(doc, {
    startY: afterTotals + 8,
    head: [["Mês", "Entradas", "Saídas", "Saldo do mês", "Saldo acumulado"]],
    body: report.months.map((month) => [
      MONTH_NAMES[month.month - 1],
      money(month.totalIn),
      money(month.totalOut),
      money(month.monthNet),
      money(month.accumulatedBalance),
    ]),
    styles: { fontSize: 8, cellPadding: 1.8 },
    headStyles: { fillColor: [22, 58, 95], textColor: 255 },
    columnStyles: {
      1: { halign: "right" },
      2: { halign: "right" },
      3: { halign: "right" },
      4: { halign: "right" },
    },
  });

  const afterMonths = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;
  autoTable(doc, {
    startY: afterMonths + 8,
    head: [["Categoria", "Entradas", "Saídas"]],
    body: report.categories.length
      ? report.categories.map((row) => [row.categoryName, money(row.totalIn), money(row.totalOut)])
      : [["Sem movimentação no período", "", ""]],
    styles: { fontSize: 8, cellPadding: 1.8 },
    headStyles: { fillColor: [22, 58, 95], textColor: 255 },
    columnStyles: { 1: { halign: "right" }, 2: { halign: "right" } },
  });

  return Buffer.from(doc.output("arraybuffer"));
}

export function cashSummaryWorkbook(report: CashSummaryReport) {
  const rows: unknown[][] = [
    ["Resumo do caixa"],
    ["Empresa", report.companyName],
    ["Período", cashSummaryPeriodLabel(report)],
    [],
    ["Saldo inicial", report.openingBalance],
    ["Entradas", report.totalIn],
    ["Saídas", report.totalOut],
    ["Resultado", report.net],
    ["Saldo final", report.closingBalance],
    [],
    ["Mês", "Entradas", "Saídas", "Saldo do mês", "Saldo acumulado"],
    ...report.months.map((month) => [
      MONTH_NAMES[month.month - 1],
      month.totalIn,
      month.totalOut,
      month.monthNet,
      month.accumulatedBalance,
    ]),
    [],
    ["Por categoria"],
    ["Categoria", "Entradas", "Saídas"],
    ...report.categories.map((row) => [row.categoryName, row.totalIn, row.totalOut]),
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!cols"] = [{ wch: 28 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 18 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Resumo");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
