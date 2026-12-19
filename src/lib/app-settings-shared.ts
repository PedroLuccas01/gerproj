export const SHIFT_EXIT_MODES = ["end_at_midnight", "end_on_exit"] as const;

export type ShiftExitMode = (typeof SHIFT_EXIT_MODES)[number];

export const DEFAULT_SHIFT_EXIT_MODE: ShiftExitMode = "end_at_midnight";

export type AppSettings = {
  shiftExitMode: ShiftExitMode;
};

export const SHIFT_EXIT_OPTIONS: { value: ShiftExitMode; title: string; description: string }[] = [
  {
    value: "end_at_midnight",
    title: "Ao sair do raio da empresa, não finalizar a jornada",
    description:
      "Registra o horário em que o colaborador saiu do raio e continua contando. Se ele não voltar nem finalizar, a jornada é encerrada automaticamente na virada do dia (00:00).",
  },
  {
    value: "end_on_exit",
    title: "Ao sair do raio da empresa, encerrar a jornada",
    description: "A jornada é finalizada automaticamente no horário em que o colaborador sai do raio da empresa.",
  },
];

export const SHIFT_END_REASONS = ["manual", "site_exit", "midnight"] as const;

export type ShiftEndReason = (typeof SHIFT_END_REASONS)[number];

export function isShiftExitMode(value: unknown): value is ShiftExitMode {
  return typeof value === "string" && (SHIFT_EXIT_MODES as readonly string[]).includes(value);
}
