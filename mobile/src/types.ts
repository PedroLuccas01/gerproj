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
};

export type ActivitySituation = "concluida" | "atrasada" | "programada" | "adiantada";
