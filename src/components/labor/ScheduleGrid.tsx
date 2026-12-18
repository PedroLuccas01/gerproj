"use client";

import {
  WEEKDAYS,
  dayHours,
  durationToMinutes,
  enableAllDays,
  minutesToDuration,
  type ScheduleDay,
} from "@/lib/labor-cost";
import { Button } from "@/components/ui";

function updateDay(days: ScheduleDay[], weekday: ScheduleDay["weekday"], patch: Partial<ScheduleDay>) {
  return days.map((day) => (day.weekday === weekday ? { ...day, ...patch } : day));
}

export function ScheduleGrid({
  days,
  onChange,
}: {
  days: ScheduleDay[];
  onChange: (days: ScheduleDay[]) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <Button type="button" variant="secondary" onClick={() => onChange(enableAllDays(days))}>
          Todos
        </Button>
      </div>
      <div className="overflow-x-auto scrollbar-minimal">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="text-xs font-semibold uppercase tracking-wide text-muted">
            <tr>
              <th className="px-2 py-2">Dia</th>
              <th className="px-2 py-2">Expediente</th>
              <th className="px-2 py-2">Entrada</th>
              <th className="px-2 py-2">Almoço</th>
              <th className="px-2 py-2">Saída</th>
              <th className="px-2 py-2">Horas</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => {
              const label = WEEKDAYS.find((item) => item.weekday === day.weekday)?.label ?? "";
              const hours = dayHours(day);
              return (
                <tr key={day.weekday} className="border-t border-line-subtle">
                  <td className="px-2 py-2 font-medium text-ink">{label}</td>
                  <td className="px-2 py-2">
                    <label className="inline-flex min-h-10 items-center gap-2 text-xs text-muted">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-line"
                        checked={day.enabled}
                        onChange={(event) =>
                          onChange(updateDay(days, day.weekday, { enabled: event.target.checked }))
                        }
                      />
                      {day.enabled ? "Sim" : "Não"}
                    </label>
                  </td>
                  <td className="px-2 py-2">
                    <input
                      type="time"
                      value={day.startTime}
                      disabled={!day.enabled}
                      onChange={(event) =>
                        onChange(updateDay(days, day.weekday, { startTime: event.target.value }))
                      }
                      className="w-full rounded-lg border border-line bg-control px-2 py-2 text-sm text-ink disabled:opacity-50"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      type="time"
                      value={minutesToDuration(day.lunchMinutes)}
                      disabled={!day.enabled}
                      onChange={(event) => {
                        const minutes = durationToMinutes(event.target.value);
                        if (minutes == null) return;
                        onChange(updateDay(days, day.weekday, { lunchMinutes: minutes }));
                      }}
                      className="w-full rounded-lg border border-line bg-control px-2 py-2 text-sm text-ink disabled:opacity-50"
                      title="Duração do almoço"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      type="time"
                      value={day.endTime}
                      disabled={!day.enabled}
                      onChange={(event) =>
                        onChange(updateDay(days, day.weekday, { endTime: event.target.value }))
                      }
                      className="w-full rounded-lg border border-line bg-control px-2 py-2 text-sm text-ink disabled:opacity-50"
                    />
                  </td>
                  <td className="px-2 py-2 tabular-nums text-muted">
                    {day.enabled ? `${hours.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} h` : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
