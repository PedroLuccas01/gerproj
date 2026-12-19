export type ProjectStatus =
  | "planejamento"
  | "em_andamento"
  | "concluido"
  | "cancelado";

export type Area =
  | "automacao"
  | "mecanica"
  | "hardware"
  | "software"
  | "gestao"
  | "compras"
  | "financeiro"
  | "pcp";

export type TaskPhase =
  | "planejamento"
  | "desenvolvimento"
  | "testes"
  | "entrega"
  | "finalizado";

export interface Collaborator {
  id: string;
  name: string;
  email: string;
  role: string;
  area: Area;
  phone: string;
  active: boolean;
}

export interface ClientAddress {
  cep: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
}

export interface Client extends ClientAddress {
  id: string;
  name: string;
  contact: string;
  email: string;
}

export interface BudgetByArea {
  automacao: number;
  mecanica: number;
  hardware: number;
  software: number;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  clientId: string | null;
  leaderId: string | null;
  durationDays: number;
  status: ProjectStatus;
  startDate: string;
  endDate: string;
  budget: number;
  budgetByArea: BudgetByArea;
  teamIds: string[];
  notes: string;
  createdAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  parentId: string | null;
  phase: TaskPhase;
  seq: number;
  name: string;
  startDate: string | null;
  endDate: string | null;
  durationDays: number;
  assigneeIds: string[];
  progress: number;
  completed: boolean;
  completedAt: string | null;
  dependencies: string[];
  order: number;
  collapsed: boolean;
}

export interface CommentAttachment {
  id: string;
  url: string;
  pathname: string;
  name: string;
  mime: string;
  size: number;
  sortOrder: number;
}

export interface ProjectHistoryEntry {
  id: string;
  projectId: string;
  taskId: string | null;
  authorId: string;
  authorName: string;
  authorEmail: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  mentionIds: string[];
  attachments: CommentAttachment[];
  attachmentUrl: string | null;
  attachmentPathname: string | null;
  attachmentName: string | null;
  attachmentMime: string | null;
  attachmentSize: number | null;
}

export interface AppState {
  collaborators: Collaborator[];
  clients: Client[];
  projects: Project[];
  tasks: Task[];
}

export type ProjectDraft = Omit<Project, "id" | "createdAt">;
export type CollaboratorDraft = Omit<Collaborator, "id">;
export type ClientDraft = Omit<Client, "id">;
