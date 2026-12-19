const REPORT_TIME_ZONE = "America/Sao_Paulo";

export function shiftHours(startedAt: string | Date, endedAt: string | Date | null, now = new Date()) {
  const start = new Date(startedAt).getTime();
  const end = endedAt ? new Date(endedAt).getTime() : now.getTime();
  const hours = (end - start) / 3_600_000;
  return hours > 0 ? hours : 0;
}

export function shiftHoursWithin(
  startedAt: string | Date,
  endedAt: string | Date,
  rangeStart: string | Date,
  rangeEnd: string | Date,
) {
  const start = Math.max(new Date(startedAt).getTime(), new Date(rangeStart).getTime());
  const end = Math.min(new Date(endedAt).getTime(), new Date(rangeEnd).getTime());
  const hours = (end - start) / 3_600_000;
  return hours > 0 ? hours : 0;
}

export function currentMonthValue(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: REPORT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value ?? "0000";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

export function monthWindow(value: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  const start = new Date(Date.UTC(year, month - 1, 1, 3, 0, 0));
  const end = new Date(Date.UTC(year, month, 1, 3, 0, 0));
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const pad = (day: number) => String(day).padStart(2, "0");
  const monthLabel = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 15)));
  return {
    start,
    end,
    monthLabel,
    periodLabel: `01/${pad(month)}/${year} a ${pad(lastDay)}/${pad(month)}/${year}`,
  };
}

export function formatShiftWhen(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatShiftTime(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

/** Intervalo entre a chegada no local e o início da jornada ("35 min", "1 h 05 min"). */
export function formatArrivalGap(arrivedAt: string | null, startedAt: string) {
  if (!arrivedAt) return null;
  const minutes = Math.max(0, Math.round((new Date(startedAt).getTime() - new Date(arrivedAt).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")} min` : `${h} h`;
}

export function shiftEndReasonLabel(reason: string | null) {
  if (reason === "site_exit") return "Finalizada automaticamente ao sair do raio";
  if (reason === "midnight") return "Finalizada automaticamente na virada do dia";
  return null;
}

export function formatDistance(meters: number | null) {
  if (meters == null) return null;
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`;
}

export function formatShiftHours(hours: number | null) {
  if (hours == null) return "—";
  return `${hours.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} h`;
}
