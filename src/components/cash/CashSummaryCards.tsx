import { formatBRL } from "@/lib/format";
import type { CashTotals } from "@/lib/cash-types";
import { cn } from "@/components/ui";

export function CashSummaryCards({ totals }: { totals: CashTotals }) {
  const cards = [
    { label: "Saldo atual", value: totals.currentBalance, highlight: true },
    { label: "Entradas", value: totals.totalIn, positive: true },
    { label: "Saídas", value: totals.totalOut, negative: true },
    { label: "Resultado", value: totals.netResult },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const negative = card.highlight && card.value < 0;
        return (
          <div
            key={card.label}
            className="rounded-xl border border-line bg-surface px-4 py-3"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-muted">{card.label}</p>
            <p
              className={cn(
                "mt-1 text-xl font-semibold",
                negative
                  ? "text-red-600 dark:text-red-400"
                  : card.positive
                    ? "text-emerald-700 dark:text-emerald-400"
                    : card.negative
                      ? "text-amber-700 dark:text-amber-400"
                      : "text-ink",
              )}
            >
              R$ {formatBRL(card.value)}
            </p>
          </div>
        );
      })}
    </div>
  );
}
