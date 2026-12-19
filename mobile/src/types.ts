export type ProjectStatus = "planejamento" | "em_andamento" | "concluido" | "cancelado";

export type BudgetByArea = {
  automacao: number;
  mecanica: number;
  hardware: number;
  software: number;
};

export type Project = {
  id: string;
  name: string;
  description: string;
  clientId: string | null;
  leaderId: string | null;
  durationDays: number;
  status: ProjectStatus;
  startDate: string;
  endDate: string;
  budget?: number;
  budgetByArea?: BudgetByArea;
  teamIds: string[];
  notes: string;
  createdAt: string;
};

export type Task = {
  id: string;
  projectId: string;
  parentId: string | null;
  phase: string;
  seq: number;
  name: string;
  startDate: string | null;
  endDate: string | null;
  durationDays: number;
  assigneeIds: string[];
  progress: number;
  completed: boolean;
  completedAt: string | null;
};

export type Collaborator = {
  id: string;
  name: string;
  email?: string;
  role?: string;
  area?: string;
  phone?: string;
  active?: boolean;
};

export type Client = {
  id: string;
  name: string;
  contact?: string;
  email?: string;
  cep?: string;
  street?: string;
  number?: string;
  complement?: string;
  district?: string;
  city?: string;
  state?: string;
  latitude?: number | null;
  longitude?: number | null;
  radiusMeters?: number;
};

export type AppState = {
  projects: Project[];
  tasks: Task[];
  collaborators: Collaborator[];
  clients: Client[];
};

export type OpenShift = {
  id: string;
  projectId: string;
  projectName: string;
  startedAt: string;
  arrivedAt?: string | null;
  startedOutside?: boolean;
  exitedAt?: string | null;
  autoEndAt?: string | null;
};

export type SiteArrival = {
  clientId: string;
  clientName: string;
  arrivedAt: string;
};

export type SiteExit = {
  clientId: string;
  exitedAt: string;
  utcOffset: number;
};

export type SiteExitResult =
  | { action: "none" }
  | { action: "ended"; shiftId: string; projectName: string; endedAt: string; reason: "site_exit" | "midnight" }
  | { action: "marked"; shiftId: string; projectName: string; exitedAt: string; autoEndAt: string };

export type ActivitySituation = "concluida" | "atrasada" | "programada" | "adiantada";
