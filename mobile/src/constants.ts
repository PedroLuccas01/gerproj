export const AREA_LABEL: Record<string, string> = {
  automacao: "Automacao",
  mecanica: "Mecanica",
  hardware: "Hardware",
  software: "Software",
  gestao: "Gestao",
  compras: "Compras",
  financeiro: "Financeiro",
  pcp: "PCP",
};

export const AREA_OPTIONS = Object.keys(AREA_LABEL);

export const STATUS_OPTIONS = [
  { value: "planejamento", label: "Planejamento" },
  { value: "em_andamento", label: "Em andamento" },
  { value: "concluido", label: "Concluido" },
  { value: "cancelado", label: "Cancelado" },
] as const;

export const STATUS_COLOR: Record<string, string> = {
  planejamento: "#3b82f6",
  em_andamento: "#22c55e",
  concluido: "#64748b",
  cancelado: "#ef4444",
};

export const PHASE_LABEL: Record<string, string> = {
  planejamento: "Planejamento",
  desenvolvimento: "Desenvolvimento",
  testes: "Testes",
  entrega: "Entrega",
  finalizado: "Finalizado",
};

export const PHASES = [
  "planejamento",
  "desenvolvimento",
  "testes",
  "entrega",
  "finalizado",
] as const;

export const TASK_PROGRESS = [0, 25, 50, 75, 100] as const;
