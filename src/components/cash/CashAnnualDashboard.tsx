"use client";

import { useMemo, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { cn } from "@/components/ui";
import { formatBRL } from "@/lib/format";
import type { CashCategoryYearRow, CashMonthlyRow } from "@/lib/cash-types";

type TooltipPoint = { x: number; y: number };

function pointerInContainer(event: MouseEvent, container: RefObject<HTMLElement | null>): TooltipPoint {
  const box = container.current?.getBoundingClientRect();
  if (!box) return { x: 0, y: 0 };
  return { x: event.clientX - box.left, y: event.clientY - box.top };
}

function FloatingTooltip({
  point,
  children,
}: {
  point: TooltipPoint;
  children: ReactNode;
}) {
  return (
    <div
      className="pointer-events-none absolute z-50 w-max max-w-[min(18rem,calc(100%-1rem))] -translate-y-full rounded-lg border border-line bg-surface px-3 py-2 shadow-lg"
      style={{ left: point.x + 12, top: point.y - 8 }}
    >
      {children}
    </div>
  );
}

const IN_COLORS = [
  "var(--cash-chart-in-1)",
  "var(--cash-chart-in-2)",
  "var(--cash-chart-in-3)",
  "var(--cash-chart-in-4)",
  "var(--cash-chart-in-5)",
];
const OUT_COLORS = [
  "var(--cash-chart-out-1)",
  "var(--cash-chart-out-2)",
  "var(--cash-chart-out-3)",
  "var(--cash-chart-out-4)",
  "var(--cash-chart-out-5)",
];

type Props = {
  year: number;
  months: CashMonthlyRow[];
  categories: CashCategoryYearRow[];
  yearTotalIn: number;
  yearTotalOut: number;
  openingBalance: number;
};

function formatAxis(value: number) {
  if (value >= 1000) return `R$ ${Math.round(value / 1000)}k`;
  return `R$ ${Math.round(value)}`;
}

function formatCompact(value: number) {
  if (value >= 1000) return `${Math.round(value / 1000)}k`;
  return formatBRL(value);
}

function CategoryTooltip({
  categoryName,
  categories,
}: {
  categoryName: string;
  categories: CashCategoryYearRow[];
}) {
  const row = categories.find((item) => item.categoryName === categoryName);
  const totalIn = row?.totalIn ?? 0;
  const totalOut = row?.totalOut ?? 0;

  return (
    <>
      <p className="text-sm font-semibold text-navy">{categoryName}</p>
      <div className="mt-1.5 space-y-0.5 text-xs">
        <p>
          <span className="text-muted">Entradas: </span>
          <span className="font-medium text-emerald-700 dark:text-emerald-400">
            R$ {formatBRL(totalIn)}
          </span>
        </p>
        <p>
          <span className="text-muted">Saídas: </span>
          <span className="font-medium text-amber-700 dark:text-amber-400">
            R$ {formatBRL(totalOut)}
          </span>
        </p>
      </div>
    </>
  );
}

function MonthTooltip({ month }: { month: CashMonthlyRow }) {
  return (
    <>
      <p className="text-sm font-semibold text-navy">{month.label}</p>
      <div className="mt-1.5 space-y-0.5 text-xs">
        <p>
          <span className="text-muted">Entradas: </span>
          <span className="font-medium text-emerald-700 dark:text-emerald-400">
            R$ {formatBRL(month.totalIn)}
          </span>
        </p>
        <p>
          <span className="text-muted">Saídas: </span>
          <span className="font-medium text-amber-700 dark:text-amber-400">
            R$ {formatBRL(month.totalOut)}
          </span>
        </p>
        <p>
          <span className="text-muted">Saldo do mês: </span>
          <span className="font-medium text-ink">R$ {formatBRL(month.monthNet)}</span>
        </p>
        <p>
          <span className="text-muted">Saldo acumulado: </span>
          <span className="font-medium text-ink">R$ {formatBRL(month.accumulatedBalance)}</span>
        </p>
      </div>
    </>
  );
}

function DonutChart({
  title,
  slices,
  emptyLabel,
  activeCategory,
  onCategoryHover,
}: {
  title: string;
  slices: Array<{ label: string; value: number; color: string }>;
  emptyLabel: string;
  activeCategory: string | null;
  onCategoryHover: (label: string, event: MouseEvent) => void;
}) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const size = 168;
  const stroke = 28;
  const hitStroke = 40;
  const radius = (size - hitStroke) / 2;
  const circumference = 2 * Math.PI * radius;

  const sliceGeometry = useMemo(() => {
    let offset = 0;
    return slices.map((slice) => {
      const length = (slice.value / total) * circumference;
      const dasharray = `${length} ${circumference - length}`;
      const dashoffset = -offset;
      offset += length;
      return { ...slice, dasharray, dashoffset };
    });
  }, [slices, total, circumference]);

  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <h4 className="text-center text-xs font-semibold uppercase tracking-wide text-muted">
        {title}
      </h4>
      {total <= 0 ? (
        <p className="mt-8 text-center text-sm text-muted">{emptyLabel}</p>
      ) : (
        <div className="mt-4 flex flex-col items-center gap-4 lg:flex-row lg:items-start">
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="-rotate-90 shrink-0"
            role="img"
            aria-label={title}
          >
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth={stroke}
              className="pointer-events-none text-surface-2"
            />
            {sliceGeometry.map((slice) => {
              const active = activeCategory === slice.label;
              return (
                <g key={slice.label}>
                  <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={hitStroke}
                    strokeDasharray={slice.dasharray}
                    strokeDashoffset={slice.dashoffset}
                    strokeLinecap="butt"
                    className="cursor-pointer"
                    onMouseEnter={(event) => onCategoryHover(slice.label, event)}
                    onMouseMove={(event) => onCategoryHover(slice.label, event)}
                    onClick={(event) => onCategoryHover(slice.label, event)}
                    role="button"
                    tabIndex={0}
                    aria-label={`${slice.label}: R$ ${formatBRL(slice.value)}`}
                  />
                  <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={slice.color}
                    strokeWidth={stroke}
                    strokeDasharray={slice.dasharray}
                    strokeDashoffset={slice.dashoffset}
                    strokeLinecap="butt"
                    className="pointer-events-none transition-opacity duration-150"
                    style={{ opacity: activeCategory && !active ? 0.45 : 1 }}
                  />
                </g>
              );
            })}
          </svg>
          <ul className="min-w-0 flex-1 space-y-2 text-xs">
            {sliceGeometry.map((slice) => {
              const pct = ((slice.value / total) * 100).toFixed(1);
              const active = activeCategory === slice.label;
              return (
                <li key={slice.label}>
                  <button
                    type="button"
                    className={cn(
                      "flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left transition",
                      active ? "bg-hover" : "hover:bg-hover",
                    )}
                    onMouseEnter={(event) => onCategoryHover(slice.label, event)}
                    onMouseMove={(event) => onCategoryHover(slice.label, event)}
                    onClick={(event) => onCategoryHover(slice.label, event)}
                  >
                    <span
                      className="mt-1 h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="text-ink">
                      <span className="font-medium">{slice.label}</span>
                      <span className="text-muted">
                        {" "}
                        ({pct}%) — R$ {formatBRL(slice.value)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

export function CashAnnualDashboard({
  year,
  months,
  categories,
  yearTotalIn,
  yearTotalOut,
  openingBalance,
}: Props) {
  const finalBalance = months.at(-1)?.accumulatedBalance ?? openingBalance;
  const monthChartRef = useRef<HTMLDivElement>(null);
  const categorySectionRef = useRef<HTMLDivElement>(null);
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const [monthTooltipPoint, setMonthTooltipPoint] = useState<TooltipPoint | null>(null);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [categoryTooltipPoint, setCategoryTooltipPoint] = useState<TooltipPoint | null>(null);

  const showMonthTooltip = (month: number, event: MouseEvent) => {
    setHoveredMonth(month);
    setMonthTooltipPoint(pointerInContainer(event, monthChartRef));
  };

  const showCategoryTooltip = (label: string, event: MouseEvent) => {
    setActiveCategory(label);
    setCategoryTooltipPoint(pointerInContainer(event, categorySectionRef));
  };

  const chart = useMemo(() => {
    const width = 920;
    const height = 320;
    const pad = { top: 28, right: 130, bottom: 36, left: 56 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxValue = Math.max(
      1,
      ...months.flatMap((m) => [m.totalIn, m.totalOut, m.accumulatedBalance]),
    );
    const niceMax = Math.ceil(maxValue / 5000) * 5000 || 5000;
    const ySteps = 5;

    const xStep = plotW / months.length;
    const barW = Math.min(18, xStep * 0.22);

    const y = (value: number) => pad.top + plotH - (value / niceMax) * plotH;
    const xCenter = (index: number) => pad.left + xStep * index + xStep / 2;

    const linePoints = months
      .map((month, index) => `${xCenter(index)},${y(month.accumulatedBalance)}`)
      .join(" ");

    return { width, height, pad, plotW, plotH, niceMax, ySteps, xStep, barW, y, xCenter, linePoints };
  }, [months]);

  const incomeSlices = categories
    .filter((row) => row.totalIn > 0)
    .sort((a, b) => b.totalIn - a.totalIn)
    .map((row, index) => ({
      label: row.categoryName,
      value: row.totalIn,
      color: IN_COLORS[index % IN_COLORS.length],
    }));

  const expenseSlices = categories
    .filter((row) => row.totalOut > 0)
    .sort((a, b) => b.totalOut - a.totalOut)
    .map((row, index) => ({
      label: row.categoryName,
      value: row.totalOut,
      color: OUT_COLORS[index % OUT_COLORS.length],
    }));

  const hoveredMonthData =
    hoveredMonth != null ? months.find((m) => m.month === hoveredMonth) : null;

  return (
    <div
      className="space-y-4 [--cash-chart-in-1:#059669] [--cash-chart-in-2:#10b981] [--cash-chart-in-3:#34d399] [--cash-chart-in-4:#6ee7b7] [--cash-chart-in-5:#a7f3d0] [--cash-chart-out-1:#d97706] [--cash-chart-out-2:#f59e0b] [--cash-chart-out-3:#fbbf24] [--cash-chart-out-4:#fcd34d] [--cash-chart-out-5:#fde68a] dark:[--cash-chart-in-1:#34d399] dark:[--cash-chart-in-2:#6ee7b7] dark:[--cash-chart-in-3:#10b981] dark:[--cash-chart-in-4:#059669] dark:[--cash-chart-in-5:#047857] dark:[--cash-chart-out-1:#fb923c] dark:[--cash-chart-out-2:#fbbf24] dark:[--cash-chart-out-3:#f59e0b] dark:[--cash-chart-out-4:#d97706] dark:[--cash-chart-out-5:#b45309]"
    >
      <div className="overflow-hidden rounded-xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand">
              Resumo financeiro anual
            </p>
            <h3 className="mt-1 text-lg font-semibold text-navy">
              Evolução mensal de fluxos e saldo
            </h3>
            <p className="mt-1 text-xs text-muted">Ano {year}</p>
          </div>
          <div className="rounded-lg border border-line bg-surface-2 px-4 py-2 text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
              Saldo final do ano
            </p>
            <p className="text-lg font-bold text-ink">R$ {formatBRL(finalBalance)}</p>
          </div>
        </div>

        <div
          ref={monthChartRef}
          className="relative mt-5 overflow-x-auto"
          onMouseLeave={() => {
            setHoveredMonth(null);
            setMonthTooltipPoint(null);
          }}
        >
          {hoveredMonthData && monthTooltipPoint ? (
            <FloatingTooltip point={monthTooltipPoint}>
              <MonthTooltip month={hoveredMonthData} />
            </FloatingTooltip>
          ) : null}
          <svg
            viewBox={`0 0 ${chart.width} ${chart.height}`}
            className="min-w-[720px] w-full text-muted"
            role="img"
            aria-label={`Gráfico anual de entradas, saídas e saldo acumulado em ${year}`}
          >
            {Array.from({ length: chart.ySteps + 1 }, (_, step) => {
              const value = (chart.niceMax / chart.ySteps) * step;
              const yPos = chart.y(value);
              return (
                <g key={step} className="pointer-events-none">
                  <line
                    x1={chart.pad.left}
                    x2={chart.width - chart.pad.right}
                    y1={yPos}
                    y2={yPos}
                    stroke="currentColor"
                    strokeOpacity={0.15}
                  />
                  <text
                    x={chart.pad.left - 8}
                    y={yPos + 4}
                    textAnchor="end"
                    className="fill-muted text-[10px]"
                  >
                    {formatAxis(value)}
                  </text>
                </g>
              );
            })}

            <polyline
              points={chart.linePoints}
              fill="none"
              className="pointer-events-none stroke-ink"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {months.map((month, index) => (
              <g key={`bal-${month.month}`} className="pointer-events-none">
                <circle
                  cx={chart.xCenter(index)}
                  cy={chart.y(month.accumulatedBalance)}
                  r={4}
                  className="fill-surface stroke-ink"
                  strokeWidth={2}
                />
                {month.accumulatedBalance > 0 && month.totalIn + month.totalOut > 0 ? (
                  <text
                    x={chart.xCenter(index)}
                    y={chart.y(month.accumulatedBalance) - 10}
                    textAnchor="middle"
                    className="fill-ink text-[9px] font-semibold"
                  >
                    {formatCompact(month.accumulatedBalance)}
                  </text>
                ) : null}
              </g>
            ))}

            {months.map((month, index) => {
              const cx = chart.xCenter(index);
              const bottom = chart.pad.top + chart.plotH;
              const inTop = chart.y(month.totalIn);
              const outTop = chart.y(month.totalOut);
              const active = hoveredMonth === month.month;
              return (
                <g key={`bars-${month.month}`} className="pointer-events-none">
                  <rect
                    x={cx - chart.barW - 2}
                    y={inTop}
                    width={chart.barW}
                    height={Math.max(0, bottom - inTop)}
                    rx={3}
                    className="fill-emerald-600 dark:fill-emerald-400"
                    opacity={active || hoveredMonth === null ? 1 : 0.45}
                  />
                  <rect
                    x={cx + 2}
                    y={outTop}
                    width={chart.barW}
                    height={Math.max(0, bottom - outTop)}
                    rx={3}
                    className="fill-amber-600 dark:fill-amber-400"
                    opacity={active || hoveredMonth === null ? 1 : 0.45}
                  />
                  {month.totalIn > 0 ? (
                    <text
                      x={cx - chart.barW / 2 - 2}
                      y={inTop - 6}
                      textAnchor="middle"
                      className="fill-emerald-700 text-[9px] font-medium dark:fill-emerald-300"
                    >
                      {formatCompact(month.totalIn)}
                    </text>
                  ) : null}
                  {month.totalOut > 0 ? (
                    <text
                      x={cx + chart.barW / 2 + 2}
                      y={outTop - 6}
                      textAnchor="middle"
                      className="fill-amber-700 text-[9px] font-medium dark:fill-amber-300"
                    >
                      {formatCompact(month.totalOut)}
                    </text>
                  ) : null}
                  <text
                    x={cx}
                    y={chart.height - 12}
                    textAnchor="middle"
                    className={cn(
                      "text-[10px]",
                      active ? "fill-ink font-semibold" : "fill-muted",
                    )}
                  >
                    {month.label}
                  </text>
                </g>
              );
            })}

            {months.map((month, index) => {
              const cx = chart.xCenter(index);
              return (
                <rect
                  key={`hit-${month.month}`}
                  x={cx - chart.xStep / 2 + 4}
                  y={chart.pad.top}
                  width={chart.xStep - 8}
                  height={chart.plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={(event) => showMonthTooltip(month.month, event)}
                  onMouseMove={(event) => showMonthTooltip(month.month, event)}
                />
              );
            })}

            <g
              transform={`translate(${chart.width - chart.pad.right + 16}, ${chart.pad.top})`}
              className="pointer-events-none"
            >
              <rect x={0} y={0} width={10} height={10} rx={2} className="fill-emerald-600 dark:fill-emerald-400" />
              <text x={16} y={9} className="fill-muted text-[10px]">
                Entradas
              </text>
              <rect x={0} y={22} width={10} height={10} rx={2} className="fill-amber-600 dark:fill-amber-400" />
              <text x={16} y={31} className="fill-muted text-[10px]">
                Saídas
              </text>
              <line x1={0} y1={48} x2={12} y2={48} className="stroke-ink" strokeWidth={2.5} />
              <circle cx={6} cy={48} r={3} className="fill-surface stroke-ink" strokeWidth={1.5} />
              <text x={16} y={51} className="fill-muted text-[10px]">
                Saldo acumulado
              </text>
            </g>
          </svg>
        </div>

        <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
          <span>
            Entradas no ano:{" "}
            <strong className="text-emerald-700 dark:text-emerald-400">
              R$ {formatBRL(yearTotalIn)}
            </strong>
          </span>
          <span>
            Saídas no ano:{" "}
            <strong className="text-amber-700 dark:text-amber-400">
              R$ {formatBRL(yearTotalOut)}
            </strong>
          </span>
        </div>
      </div>

      <div
        ref={categorySectionRef}
        className="relative"
        onMouseLeave={() => {
          setActiveCategory(null);
          setCategoryTooltipPoint(null);
        }}
      >
        {activeCategory && categoryTooltipPoint ? (
          <FloatingTooltip point={categoryTooltipPoint}>
            <CategoryTooltip categoryName={activeCategory} categories={categories} />
          </FloatingTooltip>
        ) : null}

        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">
          Por categoria no ano
        </h3>
        <p className="mb-3 mt-1 text-xs text-muted">
          Passe o mouse sobre uma categoria para ver entradas e saídas.
        </p>

        <div className="grid gap-4 lg:grid-cols-2">
          <DonutChart
            title="Entradas por categoria"
            slices={incomeSlices}
            emptyLabel="Sem entradas neste ano."
            activeCategory={activeCategory}
            onCategoryHover={showCategoryTooltip}
          />
          <DonutChart
            title="Saídas por categoria"
            slices={expenseSlices}
            emptyLabel="Sem saídas neste ano."
            activeCategory={activeCategory}
            onCategoryHover={showCategoryTooltip}
          />
        </div>
      </div>
    </div>
  );
}
