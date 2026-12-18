export const WEEKDAYS = [
  { weekday: 1, label: "Segunda" },
  { weekday: 2, label: "Terça" },
  { weekday: 3, label: "Quarta" },
  { weekday: 4, label: "Quinta" },
  { weekday: 5, label: "Sexta" },
  { weekday: 6, label: "Sábado" },
  { weekday: 7, label: "Domingo" },
] as const;

export type Weekday = (typeof WEEKDAYS)[number]["weekday"];

export type ScheduleDay = {
  weekday: Weekday;
  enabled: boolean;
  startTime: string;
  lunchMinutes: number;
  endTime: string;
};

export const ALLOWANCE_TYPES = [
  { id: "transporte", label: "Transporte" },
  { id: "refeicao", label: "Refeição" },
] as const;

export type AllowanceType = (typeof ALLOWANCE_TYPES)[number]["id"];

export type AllowanceEntry = {
  type: AllowanceType;
  amount: number;
};

export type LaborCostInput = {
  salary: number;
  entries: AllowanceEntry[];
  days: ScheduleDay[];
};

export type LaborCostSummary = {
  weeklyHours: number;
  weeklyDays: number;
  monthlyHours: number;
  monthlyDays: number;
  salaryHourly: number;
  salaryDaily: number;
  transportMonthly: number;
  transportDaily: number;
  mealMonthly: number;
  mealDaily: number;
  hourlyCost: number;
  dailyCost: number;
};

const MONTH_DAYS = 22;
const WEEK_DAYS = 5;

export function defaultSchedule(): ScheduleDay[] {
  return WEEKDAYS.map(({ weekday }) => {
    const enabled = weekday <= 5;
    const endTime = weekday === 5 ? "17:00" : "18:00";
    return {
      weekday,
      enabled,
      startTime: "08:00",
      lunchMinutes: 60,
      endTime,
    };
  });
}

export function minutesFromClock(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function durationToMinutes(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 12 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function minutesToDuration(minutes: number) {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

export function dayHours(day: ScheduleDay) {
  if (!day.enabled) return 0;
  const start = minutesFromClock(day.startTime);
  const end = minutesFromClock(day.endTime);
  if (start == null || end == null) return 0;
  const lunch = Number.isFinite(day.lunchMinutes) ? Math.max(0, day.lunchMinutes) : 0;
  const minutes = end - start - lunch;
  return minutes > 0 ? minutes / 60 : 0;
}

export function allowanceLabel(type: AllowanceType) {
  return ALLOWANCE_TYPES.find((item) => item.id === type)?.label ?? type;
}

export function allowanceAmount(entries: AllowanceEntry[], type: AllowanceType) {
  return entries.find((entry) => entry.type === type)?.amount ?? 0;
}

export function summarizeLaborCost(input: LaborCostInput): LaborCostSummary {
  const weeklyHours = input.days.reduce((sum, day) => sum + dayHours(day), 0);
  const weeklyDays = input.days.filter((day) => dayHours(day) > 0).length;
  const monthlyDays = weeklyDays * (MONTH_DAYS / WEEK_DAYS);
  const monthlyHours = weeklyHours * (MONTH_DAYS / WEEK_DAYS);
  const transportMonthly = allowanceAmount(input.entries, "transporte");
  const mealMonthly = allowanceAmount(input.entries, "refeicao");
  const salaryHourly = monthlyHours > 0 ? input.salary / monthlyHours : 0;
  const salaryDaily = monthlyDays > 0 ? input.salary / monthlyDays : 0;
  const transportDaily = monthlyDays > 0 ? transportMonthly / monthlyDays : 0;
  const mealDaily = monthlyDays > 0 ? mealMonthly / monthlyDays : 0;
  return {
    weeklyHours,
    weeklyDays,
    monthlyHours,
    monthlyDays,
    salaryHourly,
    salaryDaily,
    transportMonthly,
    transportDaily,
    mealMonthly,
    mealDaily,
    hourlyCost: salaryHourly,
    dailyCost: salaryDaily + transportDaily + mealDaily,
  };
}

export function parseEntries(value: unknown): AllowanceEntry[] | null {
  if (!Array.isArray(value)) return null;
  const entries: AllowanceEntry[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const type = (item as { type?: unknown }).type;
    const amount = (item as { amount?: unknown }).amount;
    if (type !== "transporte" && type !== "refeicao") return null;
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) return null;
    if (entries.some((entry) => entry.type === type)) return null;
    entries.push({ type, amount: Math.round(amount * 100) / 100 });
  }
  return entries;
}

export function parseSchedule(value: unknown): ScheduleDay[] | null {
  if (!Array.isArray(value) || value.length !== 7) return null;
  const days: ScheduleDay[] = [];
  for (const weekday of WEEKDAYS.map((item) => item.weekday)) {
    const row = value.find((item) => {
      return Boolean(item) && typeof item === "object" && (item as { weekday?: unknown }).weekday === weekday;
    }) as Partial<ScheduleDay> | undefined;
    if (!row) return null;
    const startTime = typeof row.startTime === "string" ? row.startTime : "";
    const endTime = typeof row.endTime === "string" ? row.endTime : "";
    const lunchMinutes = typeof row.lunchMinutes === "number" ? row.lunchMinutes : Number.NaN;
    if (minutesFromClock(startTime) == null || minutesFromClock(endTime) == null) return null;
    if (!Number.isInteger(lunchMinutes) || lunchMinutes < 0 || lunchMinutes > 12 * 60) return null;
    days.push({
      weekday,
      enabled: Boolean(row.enabled),
      startTime,
      lunchMinutes,
      endTime,
    });
  }
  return days;
}

export function scheduleError(days: ScheduleDay[]) {
  const invalid = days.find((day) => day.enabled && dayHours(day) <= 0);
  if (invalid) {
    const label = WEEKDAYS.find((item) => item.weekday === invalid.weekday)?.label ?? "Dia";
    return `${label}: a saída precisa ser depois da entrada, já descontado o almoço.`;
  }
  if (!days.some((day) => dayHours(day) > 0)) {
    return "Marque ao menos um dia com expediente.";
  }
  return null;
}

export function enableAllDays(days: ScheduleDay[]): ScheduleDay[] {
  return days.map((day) => ({ ...day, enabled: true }));
}
