export type ScheduleDay = {
  weekday: number;
  enabled: boolean;
  startTime: string;
  lunchMinutes: number;
  endTime: string;
};

export type AllowanceEntry = {
  type: "transporte" | "refeicao";
  amount: number;
};

export function defaultSchedule(): ScheduleDay[] {
  return [1, 2, 3, 4, 5, 6, 7].map((weekday) => {
    const enabled = weekday <= 5;
    return {
      weekday,
      enabled,
      startTime: "08:00",
      lunchMinutes: 60,
      endTime: weekday === 5 ? "17:00" : "18:00",
    };
  });
}
