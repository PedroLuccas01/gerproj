import type { Project as DbProject } from "@prisma/client";
import { AREA_LABEL, BUDGET_AREAS, STATUS_LABEL } from "@/lib/constants";
import { formatBRL } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import type { AuditAction, AuditEntityType, AuditEvent, AuditField } from "@/lib/audit-shared";
import { isAuditField } from "@/lib/audit-shared";
import type { AuthUser } from "@/lib/auth-types";
import type { BudgetByArea, Project, ProjectStatus, Task } from "@/lib/types";

export type AuditActor = {
  id: string;
  name: string;
  email: string;
};

export type AuditWrite = {
  actor: AuditActor;
  field: AuditField;
  action?: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  entityLabel: string;
  summary: string;
  oldValue?: unknown;
  newValue?: unknown;
};

type ProjectWithTeam = DbProject & { team: { collaboratorId: string }[] };

export function toAuditActor(user: Pick<AuthUser, "id" | "name" | "email">): AuditActor {
  return { id: user.id, name: user.name, email: user.email };
}

function isoDate(value: Date): string {
  const y = value.getUTCFullYear();
  const m = String(value.getUTCMonth() + 1).padStart(2, "0");
  const d = String(value.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatIsoBr(iso: string) {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function money(value: number) {
  return Math.round(Number(value) * 100);
}

function sameMoney(a: number, b: number) {
  return money(a) === money(b);
}

function sameIds(a: string[], b: string[]) {
  if (a.length !== b.length) return false;
  const left = [...a].sort();
  const right = [...b].sort();
  return left.every((id, index) => id === right[index]);
}

function snapshotJson(value: unknown) {
  if (value === undefined) return "";
  return JSON.stringify(value);
}

function toCreateData(entry: AuditWrite) {
  return {
    actorId: entry.actor.id,
    actorName: entry.actor.name,
    actorEmail: entry.actor.email,
    field: entry.field,
    action: entry.action ?? "update",
    entityType: entry.entityType,
    entityId: entry.entityId,
    entityLabel: entry.entityLabel,
    summary: entry.summary,
    oldValue: snapshotJson(entry.oldValue),
    newValue: snapshotJson(entry.newValue),
  };
}

export async function recordAudits(entries: AuditWrite[]) {
  if (!entries.length) return;
  await prisma.auditLog.createMany({ data: entries.map(toCreateData) });
}

export async function recordAudit(entry: AuditWrite) {
  await prisma.auditLog.create({ data: toCreateData(entry) });
}

export function mapAuditEvent(row: {
  id: string;
  createdAt: Date;
  actorName: string;
  actorEmail: string;
  field: string;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel: string;
  summary: string;
}): AuditEvent | null {
  if (!isAuditField(row.field)) return null;
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    actorName: row.actorName,
    actorEmail: row.actorEmail,
    field: row.field,
    action:
      row.action === "auto"
        ? "auto"
        : row.action === "create"
          ? "create"
          : row.action === "delete"
            ? "delete"
            : "update",
    entityType:
      row.entityType === "user"
        ? "user"
        : row.entityType === "caixa"
          ? "caixa"
          : "project",
    entityId: row.entityId,
    entityLabel: row.entityLabel,
    summary: row.summary,
  };
}

function prazoText(start: string, end: string, days: number) {
  return `${formatIsoBr(start)} – ${formatIsoBr(end)} (${days} ${days === 1 ? "dia" : "dias"})`;
}

function budgetSnapshot(row: {
  budget: number;
  budgetAutomacao: number;
  budgetMecanica: number;
  budgetHardware: number;
  budgetSoftware: number;
}) {
  return {
    total: row.budget,
    automacao: row.budgetAutomacao,
    mecanica: row.budgetMecanica,
    hardware: row.budgetHardware,
    software: row.budgetSoftware,
  };
}

function nextBudget(row: ProjectWithTeam, patch: Partial<Project>) {
  const current = budgetSnapshot(row);
  return {
    total: patch.budget !== undefined ? patch.budget : current.total,
    automacao: patch.budgetByArea?.automacao ?? current.automacao,
    mecanica: patch.budgetByArea?.mecanica ?? current.mecanica,
    hardware: patch.budgetByArea?.hardware ?? current.hardware,
    software: patch.budgetByArea?.software ?? current.software,
  };
}

function budgetChanged(
  oldSnap: ReturnType<typeof budgetSnapshot>,
  nextSnap: ReturnType<typeof budgetSnapshot>,
) {
  return (
    !sameMoney(oldSnap.total, nextSnap.total) ||
    BUDGET_AREAS.some((area) => !sameMoney(oldSnap[area.key], nextSnap[area.key]))
  );
}

function budgetSummary(
  oldSnap: ReturnType<typeof budgetSnapshot>,
  nextSnap: ReturnType<typeof budgetSnapshot>,
) {
  const parts: string[] = [];
  if (!sameMoney(oldSnap.total, nextSnap.total)) {
    parts.push(`total R$ ${formatBRL(oldSnap.total)} → R$ ${formatBRL(nextSnap.total)}`);
  }
  for (const area of BUDGET_AREAS) {
    if (sameMoney(oldSnap[area.key], nextSnap[area.key])) continue;
    parts.push(`${area.label} R$ ${formatBRL(oldSnap[area.key])} → R$ ${formatBRL(nextSnap[area.key])}`);
  }
  return parts.join(" · ") || "Orçamento atualizado";
}

function listNames(ids: string[], names: Map<string, string>) {
  return ids
    .map((id) => names.get(id) ?? id)
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
}

function equipeText(leaderId: string | null, teamIds: string[], names: Map<string, string>) {
  const leader = leaderId ? (names.get(leaderId) ?? leaderId) : "nenhum";
  const team = listNames(teamIds, names);
  return `Líder: ${leader} · Equipe: ${team.length ? team.join(", ") : "nenhum"}`;
}

export function statusAudit(input: {
  actor: AuditActor;
  projectId: string;
  projectName: string;
  from: ProjectStatus;
  to: ProjectStatus;
  action?: AuditAction;
}): AuditWrite | null {
  if (input.from === input.to) return null;
  const fromLabel = STATUS_LABEL[input.from];
  const toLabel = STATUS_LABEL[input.to];
  const auto = input.action === "auto";
  return {
    actor: input.actor,
    field: "status",
    action: input.action ?? "update",
    entityType: "project",
    entityId: input.projectId,
    entityLabel: input.projectName,
    summary: auto
      ? `Status alterado automaticamente: ${fromLabel} → ${toLabel}`
      : `Status: ${fromLabel} → ${toLabel}`,
    oldValue: input.from,
    newValue: input.to,
  };
}

export function passwordAudit(input: {
  actor: AuditActor;
  targetId: string;
  targetName: string;
  byManagement?: boolean;
}): AuditWrite {
  return {
    actor: input.actor,
    field: "senha",
    entityType: "user",
    entityId: input.targetId,
    entityLabel: input.targetName,
    summary: input.byManagement
      ? "Senha redefinida por gestão"
      : "Senha alterada pela própria conta",
  };
}

export async function diffProjectAudits(input: {
  actor: AuditActor;
  existing: ProjectWithTeam;
  patch: Partial<Project>;
}): Promise<AuditWrite[]> {
  const { actor, existing, patch } = input;
  const entries: AuditWrite[] = [];
  const label = patch.name?.trim() || existing.name;

  if (patch.startDate !== undefined || patch.endDate !== undefined || patch.durationDays !== undefined) {
    const oldStart = isoDate(existing.startDate);
    const oldEnd = isoDate(existing.endDate);
    const nextStart = patch.startDate ?? oldStart;
    const nextEnd = patch.endDate ?? oldEnd;
    const nextDays = patch.durationDays ?? existing.durationDays;
    if (oldStart !== nextStart || oldEnd !== nextEnd || existing.durationDays !== nextDays) {
      entries.push({
        actor,
        field: "prazo",
        entityType: "project",
        entityId: existing.id,
        entityLabel: label,
        summary: `Prazo: ${prazoText(oldStart, oldEnd, existing.durationDays)} → ${prazoText(nextStart, nextEnd, nextDays)}`,
        oldValue: { startDate: oldStart, endDate: oldEnd, durationDays: existing.durationDays },
        newValue: { startDate: nextStart, endDate: nextEnd, durationDays: nextDays },
      });
    }
  }

  if (patch.status !== undefined) {
    const entry = statusAudit({
      actor,
      projectId: existing.id,
      projectName: label,
      from: existing.status,
      to: patch.status,
    });
    if (entry) entries.push(entry);
  }

  if (patch.budget !== undefined || patch.budgetByArea) {
    const oldSnap = budgetSnapshot(existing);
    const nextSnap = nextBudget(existing, patch);
    if (budgetChanged(oldSnap, nextSnap)) {
      entries.push({
        actor,
        field: "orcamento",
        entityType: "project",
        entityId: existing.id,
        entityLabel: label,
        summary: `Orçamento: ${budgetSummary(oldSnap, nextSnap)}`,
        oldValue: oldSnap,
        newValue: nextSnap,
      });
    }
  }

  if (patch.teamIds !== undefined || patch.leaderId !== undefined) {
    const oldTeam = existing.team.map((row) => row.collaboratorId);
    const nextTeam = patch.teamIds ?? oldTeam;
    const nextLeader = patch.leaderId !== undefined ? patch.leaderId : existing.leaderId;
    if (existing.leaderId !== nextLeader || !sameIds(oldTeam, nextTeam)) {
      const ids = [...new Set([...oldTeam, ...nextTeam, existing.leaderId, nextLeader].filter(Boolean))] as string[];
      const people = ids.length
        ? await prisma.collaborator.findMany({
            where: { id: { in: ids } },
            select: { id: true, name: true, area: true },
          })
        : [];
      const names = new Map(people.map((person) => [person.id, person.name]));
      const areaById = new Map(people.map((person) => [person.id, person.area]));
      const withArea = (id: string) => {
        const name = names.get(id) ?? id;
        const area = areaById.get(id);
        return area ? `${name} (${AREA_LABEL[area]})` : name;
      };
      const named = new Map(ids.map((id) => [id, withArea(id)]));
      entries.push({
        actor,
        field: "equipe",
        entityType: "project",
        entityId: existing.id,
        entityLabel: label,
        summary: `Equipe: ${equipeText(existing.leaderId, oldTeam, named)} → ${equipeText(nextLeader, nextTeam, named)}`,
        oldValue: { leaderId: existing.leaderId, teamIds: oldTeam },
        newValue: { leaderId: nextLeader, teamIds: nextTeam },
      });
    }
  }

  const cadastroParts: string[] = [];
  if (patch.name !== undefined && patch.name.trim() !== existing.name) {
    cadastroParts.push(`nome "${existing.name}" → "${patch.name.trim()}"`);
  }
  if (patch.description !== undefined && patch.description !== existing.description) {
    cadastroParts.push("descrição atualizada");
  }
  if (patch.notes !== undefined && patch.notes !== existing.notes) {
    cadastroParts.push("observações atualizadas");
  }
  if (patch.clientId !== undefined && patch.clientId !== existing.clientId) {
    const clientIds = [existing.clientId, patch.clientId].filter(Boolean) as string[];
    const clients = clientIds.length
      ? await prisma.client.findMany({ where: { id: { in: clientIds } }, select: { id: true, name: true } })
      : [];
    const clientName = new Map(clients.map((client) => [client.id, client.name]));
    const oldClient = existing.clientId ? (clientName.get(existing.clientId) ?? "cliente") : "nenhum";
    const nextClient = patch.clientId ? (clientName.get(patch.clientId) ?? "cliente") : "nenhum";
    cadastroParts.push(`cliente ${oldClient} → ${nextClient}`);
  }
  if (cadastroParts.length) {
    entries.push({
      actor,
      field: "cadastro",
      entityType: "project",
      entityId: existing.id,
      entityLabel: label,
      summary: `Cadastro: ${cadastroParts.join(" · ")}`,
      oldValue: {
        name: existing.name,
        description: existing.description,
        notes: existing.notes,
        clientId: existing.clientId,
      },
      newValue: {
        name: patch.name?.trim() ?? existing.name,
        description: patch.description ?? existing.description,
        notes: patch.notes ?? existing.notes,
        clientId: patch.clientId ?? existing.clientId,
      },
    });
  }

  return entries;
}

function sameStringList(a: string[], b: string[]) {
  return sameIds(a, b);
}

function taskPrazoText(task: Pick<Task, "startDate" | "endDate" | "durationDays">) {
  if (!task.startDate || !task.endDate) return "sem prazo";
  return prazoText(task.startDate, task.endDate, task.durationDays);
}

export function taskCreatedAudit(input: {
  actor: AuditActor;
  projectId: string;
  projectName: string;
  taskName: string;
  count?: number;
}): AuditWrite {
  const count = input.count ?? 1;
  return {
    actor: input.actor,
    field: "tarefa",
    action: "create",
    entityType: "project",
    entityId: input.projectId,
    entityLabel: input.projectName,
    summary:
      count > 1
        ? `${count} tarefas adicionadas (${input.taskName})`
        : `Tarefa criada: ${input.taskName}`,
    newValue: { taskName: input.taskName, count },
  };
}

export function taskDeletedAudit(input: {
  actor: AuditActor;
  projectId: string;
  projectName: string;
  taskName: string;
}): AuditWrite {
  return {
    actor: input.actor,
    field: "tarefa",
    action: "delete",
    entityType: "project",
    entityId: input.projectId,
    entityLabel: input.projectName,
    summary: `Tarefa removida: ${input.taskName}`,
    oldValue: { taskName: input.taskName },
  };
}

export function taskChangeAudit(input: {
  actor: AuditActor;
  projectId: string;
  projectName: string;
  before: Task;
  after: Task;
}): AuditWrite | null {
  const parts: string[] = [];
  const { before, after } = input;

  if (before.name !== after.name) {
    parts.push(`nome "${before.name}" → "${after.name}"`);
  }
  if (
    before.startDate !== after.startDate ||
    before.endDate !== after.endDate ||
    before.durationDays !== after.durationDays
  ) {
    parts.push(`prazo ${taskPrazoText(before)} → ${taskPrazoText(after)}`);
  }
  if (before.progress !== after.progress || before.completed !== after.completed) {
    if (after.completed) {
      parts.push("marcada como concluída (100%)");
    } else {
      parts.push(`progresso ${before.progress}% → ${after.progress}%`);
    }
  }
  if (!sameStringList(before.assigneeIds, after.assigneeIds)) {
    parts.push("responsáveis atualizados");
  }
  if (before.phase !== after.phase) {
    parts.push(`fase ${before.phase} → ${after.phase}`);
  }
  if (!sameStringList(before.dependencies, after.dependencies)) {
    parts.push("dependências atualizadas");
  }

  if (!parts.length) return null;

  return {
    actor: input.actor,
    field: "tarefa",
    entityType: "project",
    entityId: input.projectId,
    entityLabel: input.projectName,
    summary: `Tarefa "${after.name}": ${parts.join(" · ")}`,
    oldValue: {
      name: before.name,
      progress: before.progress,
      completed: before.completed,
      startDate: before.startDate,
      endDate: before.endDate,
    },
    newValue: {
      name: after.name,
      progress: after.progress,
      completed: after.completed,
      startDate: after.startDate,
      endDate: after.endDate,
    },
  };
}

export function projectCreatedAudit(input: {
  actor: AuditActor;
  projectId: string;
  projectName: string;
}): AuditWrite {
  return {
    actor: input.actor,
    field: "cadastro",
    action: "create",
    entityType: "project",
    entityId: input.projectId,
    entityLabel: input.projectName,
    summary: `Projeto criado: ${input.projectName}`,
    newValue: { projectName: input.projectName },
  };
}

export function projectDeletedAudit(input: {
  actor: AuditActor;
  projectId: string;
  projectName: string;
}): AuditWrite {
  return {
    actor: input.actor,
    field: "cadastro",
    action: "delete",
    entityType: "project",
    entityId: input.projectId,
    entityLabel: input.projectName,
    summary: `Projeto excluído: ${input.projectName}`,
    oldValue: { projectName: input.projectName },
  };
}

export function cashResetAudit(input: {
  actor: AuditActor;
  transactionCount: number;
  attachmentCount: number;
  openingBalance: number;
  companyName: string;
}): AuditWrite {
  const company = input.companyName.trim() || "sem nome";
  return {
    actor: input.actor,
    field: "caixa",
    action: "delete",
    entityType: "caixa",
    entityId: "default",
    entityLabel: "Controle de caixa",
    summary: `Registros do caixa zerados por ${input.actor.name}: ${input.transactionCount} lançamento(s), ${input.attachmentCount} anexo(s). Empresa "${company}", saldo inicial R$ ${formatBRL(input.openingBalance)}.`,
    oldValue: {
      transactionCount: input.transactionCount,
      attachmentCount: input.attachmentCount,
      openingBalance: input.openingBalance,
      companyName: input.companyName,
    },
    newValue: {
      transactionCount: 0,
      attachmentCount: 0,
      openingBalance: 0,
      companyName: "",
    },
  };
}
