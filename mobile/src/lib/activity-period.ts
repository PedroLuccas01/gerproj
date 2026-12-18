import type { MyActivityItem } from "./activities";
import { todayIso } from "./dates";

export type ActivityPeriodFilter = "all" | "current" | "previous" | string;

function monthEnd(month: string) {
  const [year, mon] = month.split("-").map(Number);
  const last = new Date(year, mon, 0).getDate();
  return `${month}-${String(last).padStart(2, "0")}`;
}

export function periodBounds(period: ActivityPeriodFilter, today = todayIso()) {
  if (period === "all") return null;
  if (period === "current") {
    const month = today.slice(0, 7);
    return { start: `${month}-01`, end: monthEnd(month) };
  }
  if (period === "previous") {
    const [year, month] = today.slice(0, 7).split("-").map(Number);
    const previous = new Date(year, month - 2, 1);
    const key = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, "0")}`;
    return { start: `${key}-01`, end: monthEnd(key) };
  }
  if (/^\d{4}-\d{2}$/.test(period)) {
    return { start: `${period}-01`, end: monthEnd(period) };
  }
  return null;
}

export function overlapsPeriod(
  item: MyActivityItem,
  period: ActivityPeriodFilter,
  today = todayIso(),
) {
  const bounds = periodBounds(period, today);
  if (!bounds) return true;
  const start = item.task.startDate ?? item.task.endDate;
  const end = item.task.endDate ?? item.task.startDate;
  if (!start || !end) return false;
  return start <= bounds.end && end >= bounds.start;
}

export function periodOptions(today = todayIso()) {
  const options: { value: ActivityPeriodFilter; label: string }[] = [
    { value: "all", label: "Todos os periodos" },
    { value: "current", label: "Mes atual" },
    { value: "previous", label: "Mes anterior" },
  ];
  const [year, month] = today.slice(0, 7).split("-").map(Number);
  for (let offset = 0; offset < 6; offset += 1) {
    const date = new Date(year, month - 1 - offset, 1);
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    if (options.some((option) => option.value === value)) continue;
    const label = date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    options.push({ value, label: label.charAt(0).toUpperCase() + label.slice(1) });
  }
  return options;
}
