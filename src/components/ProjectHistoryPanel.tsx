"use client";

import { Camera, Pencil, Paperclip, Plus, Search, Trash2, UserRound, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CameraCaptureModal } from "@/components/CameraCaptureModal";
import {
  AttachmentBadge,
  AttachmentThumbnails,
  AttachmentViewerModal,
  CommentAttachmentPreview,
} from "@/components/CommentAttachmentPreview";
import { Button, TextArea, TextInput, cn } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import {
  COMMENT_ATTACHMENT_ACCEPT,
  MAX_COMMENT_ATTACHMENTS,
  validateCommentAttachment,
  type CommentAttachmentInput,
} from "@/lib/comment-attachments";
import { useFeedback } from "@/lib/feedback";
import {
  activeMentionQuery,
  filterMentionCandidates,
  formatHistoryTime,
  groupHistoryByDate,
  insertMention,
  mentionHighlightPattern,
  projectTeamMembers,
} from "@/lib/project-history";
import type { Collaborator, Project, ProjectHistoryEntry } from "@/lib/types";

function HistoryContent({
  content,
  members,
}: {
  content: string;
  members: Collaborator[];
}) {
  const pattern = useMemo(() => mentionHighlightPattern(members), [members]);
  if (!pattern) return <>{content}</>;

  const parts: ReactNode[] = [];
  let lastIndex = 0;
  for (const match of content.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > lastIndex) parts.push(content.slice(lastIndex, index));
    parts.push(
      <span key={`${index}-${match[0]}`} className="font-semibold text-blue-600 dark:text-blue-400">
        {match[0]}
      </span>,
    );
    lastIndex = index + match[0].length;
  }
  if (lastIndex < content.length) parts.push(content.slice(lastIndex));
  return <>{parts}</>;
}

function MentionComposer({
  value,
  onChange,
  members,
  placeholder,
  rows = 3,
  autoFocus = false,
}: {
  value: string;
  onChange: (value: string) => void;
  members: Collaborator[];
  placeholder?: string;
  rows?: number;
  autoFocus?: boolean;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [cursor, setCursor] = useState(0);
  const query = activeMentionQuery(value, cursor);
  const candidates = query === null ? [] : filterMentionCandidates(query, members);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, candidates.length]);

  function pick(member: Collaborator) {
    const input = textareaRef.current;
    const pos = input?.selectionStart ?? cursor;
    const next = insertMention(value, pos, member.name);
    onChange(next.next);
    setCursor(next.cursor);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(next.cursor, next.cursor);
    });
  }

  return (
    <div className="relative">
      <TextArea
        ref={textareaRef}
        value={value}
        rows={rows}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(event) => {
          onChange(event.target.value);
          setCursor(event.target.selectionStart ?? event.target.value.length);
        }}
        onClick={(event) => setCursor(event.currentTarget.selectionStart ?? 0)}
        onKeyUp={(event) => setCursor(event.currentTarget.selectionStart ?? 0)}
        onKeyDown={(event) => {
          if (!candidates.length) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex((index) => (index + 1) % candidates.length);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((index) => (index - 1 + candidates.length) % candidates.length);
          } else if (event.key === "Enter" || event.key === "Tab") {
            event.preventDefault();
            pick(candidates[activeIndex]);
          } else if (event.key === "Escape") {
            setCursor(0);
          }
        }}
      />
      {candidates.length ? (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-line bg-surface shadow-lg">
          {candidates.map((member, index) => (
            <button
              key={member.id}
              type="button"
              onMouseDown={(event) => {
                event.preventDefault();
                pick(member);
              }}
              className={cn(
                "flex w-full items-center gap-2 px-3 py-2 text-left text-sm",
                index === activeIndex ? "bg-hover text-ink" : "text-muted hover:bg-hover",
              )}
            >
              <UserRound className="h-4 w-4 shrink-0" />
              <span>{member.name}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function AttachmentPicker({
  files,
  onChange,
  maxFiles = MAX_COMMENT_ATTACHMENTS,
  onInvalidFile,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  maxFiles?: number;
  onInvalidFile?: (message: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  function addFile(file: File) {
    if (files.length >= maxFiles) {
      onInvalidFile?.(`Cada comentário aceita no máximo ${maxFiles} anexos.`);
      return;
    }
    const validationError = validateCommentAttachment(file);
    if (validationError) {
      onInvalidFile?.(validationError);
      return;
    }
    onChange([...files, file]);
  }

  function addFiles(nextFiles: FileList | null) {
    if (!nextFiles?.length) return;
    const merged = [...files];
    for (const file of nextFiles) {
      if (merged.length >= maxFiles) {
        onInvalidFile?.(`Cada comentário aceita no máximo ${maxFiles} anexos.`);
        break;
      }
      const validationError = validateCommentAttachment(file);
      if (validationError) {
        onInvalidFile?.(validationError);
        continue;
      }
      merged.push(file);
    }
    onChange(merged);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={COMMENT_ATTACHMENT_ACCEPT}
          className="hidden"
          onChange={(event) => addFiles(event.target.files)}
        />
        {files.length < maxFiles ? (
          <>
            <Button type="button" variant="secondary" onClick={() => inputRef.current?.click()}>
              <Paperclip className="h-4 w-4" />
              Anexar arquivo
            </Button>
            <Button type="button" variant="secondary" onClick={() => setCameraOpen(true)}>
              <Camera className="h-4 w-4" />
              Capturar imagem
            </Button>
          </>
        ) : null}
        <span className="text-xs text-faint">
          PDF, imagem, Word ou Excel · até {maxFiles} arquivos · 10 MB cada
        </span>
      </div>
      {files.map((file, index) => (
        <div
          key={`${file.name}-${index}`}
          className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm"
        >
          <span className="inline-flex min-w-0 items-center gap-2 truncate text-muted">
            <Paperclip className="h-4 w-4 shrink-0" />
            {file.name}
          </span>
          <button
            type="button"
            onClick={() => onChange(files.filter((_, itemIndex) => itemIndex !== index))}
            className="rounded p-1 text-muted hover:text-red-600"
            title="Remover anexo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={addFile}
      />
    </div>
  );
}

async function uploadCommentAttachment(projectId: string, file: File): Promise<CommentAttachmentInput> {
  const form = new FormData();
  form.set("file", file);
  const response = await fetch(`/api/projects/${projectId}/history/upload`, {
    method: "POST",
    body: form,
  });
  const data = (await response.json()) as CommentAttachmentInput & { error?: string };
  if (!response.ok) throw new Error(data.error || "Não foi possível enviar o arquivo.");
  return data;
}

async function uploadCommentAttachments(projectId: string, files: File[]) {
  const attachments: CommentAttachmentInput[] = [];
  for (const file of files) {
    attachments.push(await uploadCommentAttachment(projectId, file));
  }
  return attachments;
}

export function ProjectHistoryPanel({
  project,
  collaborators,
  canWrite,
  isManagement,
  scope = "project",
  taskId,
  taskLabel,
  embedded = false,
  onEntriesChange,
}: {
  project: Project;
  collaborators: Collaborator[];
  canWrite: boolean;
  isManagement: boolean;
  scope?: "project" | "task";
  taskId?: string;
  taskLabel?: string;
  embedded?: boolean;
  onEntriesChange?: () => void;
}) {
  const { user } = useAuth();
  const { confirm, notify } = useFeedback();
  const [items, setItems] = useState<ProjectHistoryEntry[] | null>(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [draftFiles, setDraftFiles] = useState<File[]>([]);
  const [showComposer, setShowComposer] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [editFiles, setEditFiles] = useState<File[]>([]);
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedAttachmentId, setSelectedAttachmentId] = useState<string | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const members = useMemo(
    () => projectTeamMembers(project, collaborators),
    [project, collaborators],
  );

  const selectedEntry = useMemo(
    () => (items ?? []).find((item) => item.id === selectedId) ?? null,
    [items, selectedId],
  );

  function openAttachmentViewer(entry: ProjectHistoryEntry, attachmentId?: string) {
    if (!entry.attachments.length) return;
    setSelectedId(entry.id);
    setSelectedAttachmentId(attachmentId ?? entry.attachments[0]?.id ?? null);
    setViewerOpen(true);
  }

  const isProjectScope = scope === "project";
  const labels = isProjectScope
    ? {
        search: "Pesquisar nos comentários...",
        add: "Adicionar comentário",
        composer: "Escreva o comentário. Use @ para mencionar alguém da equipe.",
        save: "Salvar comentário",
        loading: "Carregando comentários...",
        empty: "Nenhum comentário ainda.",
        emptySearch: "Nenhum comentário encontrado para esta busca.",
        added: "Comentário adicionado",
        updated: "Comentário atualizado",
        deleted: "Comentário excluído",
        deleteTitle: "Excluir comentário",
        deleteDescription: "Excluir este comentário do projeto?",
      }
    : {
        search: "Pesquisar nas solicitações...",
        add: "Nova solicitação",
        composer:
          "Descreva o que precisa para concluir esta atividade. Use @ para cobrar alguém da equipe.",
        save: "Salvar solicitação",
        loading: "Carregando solicitações...",
        empty: "Nenhuma solicitação para esta atividade.",
        emptySearch: "Nenhuma solicitação encontrada para esta busca.",
        added: "Solicitação registrada",
        updated: "Solicitação atualizada",
        deleted: "Solicitação excluída",
        deleteTitle: "Excluir solicitação",
        deleteDescription: "Excluir esta solicitação da atividade?",
      };

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (isProjectScope) params.set("scope", "project");
    else if (taskId) params.set("taskId", taskId);
    const response = await fetch(`/api/projects/${project.id}/history?${params.toString()}`);
    const data = (await response.json()) as { items?: ProjectHistoryEntry[]; error?: string };
    if (!response.ok) {
      throw new Error(
        data.error ||
          (isProjectScope
            ? "Não foi possível carregar os comentários."
            : "Não foi possível carregar as solicitações."),
      );
    }
    setItems(data.items ?? []);
  }, [project.id, query, isProjectScope, taskId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    setError("");
    setItems(null);
    load().catch((err: unknown) => {
      if (cancelled) return;
      setError(
        err instanceof Error
          ? err.message
          : isProjectScope
            ? "Não foi possível carregar os comentários."
            : "Não foi possível carregar as solicitações.",
      );
      setItems([]);
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  useEffect(() => {
    if (!items?.length) {
      setSelectedId(null);
      return;
    }
    if (selectedId && items.some((item) => item.id === selectedId)) {
      const selected = items.find((item) => item.id === selectedId);
      if (
        selected?.attachments.length &&
        (!selectedAttachmentId ||
          !selected.attachments.some((attachment) => attachment.id === selectedAttachmentId))
      ) {
        setSelectedAttachmentId(selected.attachments[0]?.id ?? null);
      }
      return;
    }
    const firstWithAttachment = items.find((item) => item.attachments.length);
    setSelectedId(firstWithAttachment?.id ?? items[0]?.id ?? null);
    setSelectedAttachmentId(firstWithAttachment?.attachments[0]?.id ?? null);
  }, [items, selectedId, selectedAttachmentId]);

  async function createEntry() {
    const content = draft.trim();
    if (!content && !draftFiles.length) return;
    setSaving(true);
    try {
      const attachments = draftFiles.length
        ? await uploadCommentAttachments(project.id, draftFiles)
        : [];
      const response = await fetch(`/api/projects/${project.id}/history`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content,
          attachments,
          taskId: isProjectScope ? null : taskId,
        }),
      });
      const data = (await response.json()) as ProjectHistoryEntry & { error?: string };
      if (!response.ok) {
        throw new Error(
          data.error ||
            (isProjectScope
              ? "Não foi possível salvar o comentário."
              : "Não foi possível salvar a solicitação."),
        );
      }
      setItems((prev) => [data, ...(prev ?? [])]);
      setSelectedId(data.id);
      setSelectedAttachmentId(data.attachments[0]?.id ?? null);
      setDraft("");
      setDraftFiles([]);
      setShowComposer(false);
      onEntriesChange?.();
      notify({ type: "success", title: labels.added });
    } catch (err) {
      notify({
        type: "error",
        title: "Não foi possível salvar",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveEdit(entry: ProjectHistoryEntry) {
    const content = editDraft.trim();
    const keptAttachments = entry.attachments.filter(
      (attachment) => !removedAttachmentIds.includes(attachment.id),
    );
    if (!content && !editFiles.length && !keptAttachments.length) return;
    setSaving(true);
    try {
      const attachments = editFiles.length
        ? await uploadCommentAttachments(project.id, editFiles)
        : [];
      const response = await fetch(`/api/projects/${project.id}/history/${entry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content,
          attachments,
          removedAttachmentIds,
        }),
      });
      const data = (await response.json()) as ProjectHistoryEntry & { error?: string };
      if (!response.ok) {
        throw new Error(
          data.error ||
            (isProjectScope
              ? "Não foi possível salvar o comentário."
              : "Não foi possível salvar a solicitação."),
        );
      }
      setItems((prev) => (prev ?? []).map((item) => (item.id === entry.id ? data : item)));
      setSelectedId(data.id);
      setSelectedAttachmentId(data.attachments[0]?.id ?? null);
      setEditingId(null);
      setEditDraft("");
      setEditFiles([]);
      setRemovedAttachmentIds([]);
      onEntriesChange?.();
      notify({ type: "success", title: labels.updated });
    } catch (err) {
      notify({
        type: "error",
        title: "Não foi possível salvar",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  }

  async function removeEntry(entry: ProjectHistoryEntry) {
    const ok = await confirm({
      title: labels.deleteTitle,
      description: labels.deleteDescription,
      confirmLabel: "Excluir",
      tone: "danger",
    });
    if (!ok) return;
    try {
      const response = await fetch(`/api/projects/${project.id}/history/${entry.id}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(
          data.error ||
            (isProjectScope
              ? "Não foi possível excluir o comentário."
              : "Não foi possível excluir a solicitação."),
        );
      }
      setItems((prev) => (prev ?? []).filter((item) => item.id !== entry.id));
      if (selectedId === entry.id) setSelectedId(null);
      onEntriesChange?.();
      notify({ type: "success", title: labels.deleted });
    } catch (err) {
      notify({
        type: "error",
        title: "Não foi possível excluir",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  }

  const groups = useMemo(() => groupHistoryByDate(items ?? []), [items]);

  return (
    <div className="space-y-4">
      {!embedded && taskLabel ? (
        <p className="text-sm text-muted">
          Atividade: <span className="font-medium text-ink">{taskLabel}</span>
        </p>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <TextInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={labels.search}
            className="pl-9"
          />
        </div>
        {canWrite ? (
          <Button
            variant={showComposer ? "secondary" : "primary"}
            onClick={() => {
              setShowComposer((open) => !open);
              setEditingId(null);
            }}
          >
            <Plus className="h-4 w-4" />
            {labels.add}
          </Button>
        ) : null}
      </div>

      {showComposer && canWrite ? (
        <div className="rounded-xl border border-line bg-surface p-4">
          <MentionComposer
            value={draft}
            onChange={setDraft}
            members={members}
            placeholder={labels.composer}
            autoFocus
          />
          <AttachmentPicker
            files={draftFiles}
            onChange={setDraftFiles}
            onInvalidFile={(description) =>
              notify({ type: "error", title: "Anexo inválido", description })
            }
          />
          <div className="mt-3 flex justify-end gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setShowComposer(false);
                setDraft("");
                setDraftFiles([]);
              }}
            >
              Cancelar
            </Button>
            <Button
              disabled={saving || (!draft.trim() && !draftFiles.length)}
              onClick={() => void createEntry()}
            >
              {labels.save}
            </Button>
          </div>
        </div>
      ) : null}

      <div
        className={cn(
          "grid gap-5",
          "grid-cols-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(360px,520px)]",
        )}
      >
        <div className="min-w-0">
          {items === null ? (
            <p className="text-sm text-muted">{labels.loading}</p>
          ) : error ? (
            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
          ) : !items.length ? (
            <div className="rounded-xl border border-dashed border-line px-4 py-10 text-center">
              <p className="text-sm text-muted">
                {query ? labels.emptySearch : labels.empty}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {groups.map((group) => (
                <section key={group.label}>
                  <div className="mb-3 flex items-center gap-3 text-xs font-medium text-faint">
                    <span className="h-px flex-1 bg-line-subtle" />
                    <span>{group.label}</span>
                    <span className="h-px flex-1 bg-line-subtle" />
                  </div>
                  <ol className="divide-y divide-line-subtle rounded-xl border border-line bg-surface">
                    {group.items.map((entry) => {
                      const canEdit = Boolean(user && (isManagement || entry.authorId === user.id));
                      const canDelete = isManagement;
                      const isEditing = editingId === entry.id;
                      const isSelected = selectedId === entry.id;

                      return (
                        <li key={entry.id}>
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => setSelectedId(entry.id)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                setSelectedId(entry.id);
                              }
                            }}
                            className={cn(
                              "w-full cursor-pointer px-4 py-4 text-left transition",
                              isSelected ? "bg-blue-50/70 dark:bg-blue-950/20" : "hover:bg-hover",
                            )}
                          >
                            <div className="flex items-start gap-3">
                              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                                <UserRound className="h-4 w-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                  <span className="text-sm font-semibold text-ink">{entry.authorName}</span>
                                  <span className="text-xs text-faint">{formatHistoryTime(entry.createdAt)}</span>
                                  {entry.updatedAt !== entry.createdAt ? (
                                    <span className="text-[11px] text-faint">· editado</span>
                                  ) : null}
                                  <div className="ml-auto flex items-center gap-1">
                                    {canEdit && !isEditing ? (
                                      <span
                                        role="button"
                                        tabIndex={0}
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          setEditingId(entry.id);
                                          setEditDraft(entry.content);
                                          setEditFiles([]);
                                          setRemovedAttachmentIds([]);
                                          setShowComposer(false);
                                        }}
                                        onKeyDown={(event) => {
                                          if (event.key === "Enter" || event.key === " ") {
                                            event.preventDefault();
                                            event.stopPropagation();
                                          }
                                        }}
                                        className="rounded p-1 text-faint hover:bg-hover hover:text-muted"
                                        title="Editar comentário"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </span>
                                    ) : null}
                                    {canDelete ? (
                                      <span
                                        role="button"
                                        tabIndex={0}
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          void removeEntry(entry);
                                        }}
                                        className="rounded p-1 text-faint hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                        title="Excluir comentário"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </span>
                                    ) : null}
                                  </div>
                                </div>

                                {isEditing ? (
                                  <div
                                    className="mt-3 space-y-3"
                                    onClick={(event) => event.stopPropagation()}
                                  >
                                    <MentionComposer
                                      value={editDraft}
                                      onChange={setEditDraft}
                                      members={members}
                                      rows={4}
                                    />
                                    {entry.attachments
                                      .filter((attachment) => !removedAttachmentIds.includes(attachment.id))
                                      .map((attachment) => (
                                        <div key={attachment.id} className="flex items-center gap-2">
                                          <AttachmentBadge
                                            name={attachment.name}
                                            onOpen={() => openAttachmentViewer(entry, attachment.id)}
                                          />
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setRemovedAttachmentIds((prev) => [...prev, attachment.id])
                                            }
                                            className="text-xs text-red-600 dark:text-red-400"
                                          >
                                            Remover
                                          </button>
                                        </div>
                                      ))}
                                    <AttachmentPicker
                                      files={editFiles}
                                      onChange={setEditFiles}
                                      maxFiles={Math.max(
                                        0,
                                        MAX_COMMENT_ATTACHMENTS -
                                          entry.attachments.filter(
                                            (attachment) => !removedAttachmentIds.includes(attachment.id),
                                          ).length,
                                      )}
                                      onInvalidFile={(description) =>
                                        notify({ type: "error", title: "Anexo inválido", description })
                                      }
                                    />
                                    <div className="flex justify-end gap-2">
                                      <Button
                                        variant="ghost"
                                        onClick={() => {
                                          setEditingId(null);
                                          setEditDraft("");
                                          setEditFiles([]);
                                          setRemovedAttachmentIds([]);
                                        }}
                                      >
                                        Cancelar
                                      </Button>
                                      <Button
                                        disabled={
                                          saving ||
                                          (!editDraft.trim() &&
                                            !editFiles.length &&
                                            !entry.attachments.some(
                                              (attachment) => !removedAttachmentIds.includes(attachment.id),
                                            ))
                                        }
                                        onClick={() => void saveEdit(entry)}
                                      >
                                        Salvar
                                      </Button>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    {entry.content ? (
                                      <p className="mt-2 whitespace-pre-wrap text-[15px] leading-7 text-ink">
                                        <HistoryContent content={entry.content} members={members} />
                                      </p>
                                    ) : null}
                                    {entry.attachments.length ? (
                                      <>
                                        <div className="mt-2 flex flex-wrap gap-1.5">
                                          {entry.attachments.map((attachment) => (
                                            <AttachmentBadge
                                              key={attachment.id}
                                              name={attachment.name}
                                              onOpen={() => {
                                                setSelectedId(entry.id);
                                                setSelectedAttachmentId(attachment.id);
                                                openAttachmentViewer(entry, attachment.id);
                                              }}
                                            />
                                          ))}
                                        </div>
                                        <AttachmentThumbnails
                                          attachments={entry.attachments}
                                          onOpen={(attachmentId) => {
                                            setSelectedId(entry.id);
                                            setSelectedAttachmentId(attachmentId);
                                            openAttachmentViewer(entry, attachmentId);
                                          }}
                                        />
                                      </>
                                    ) : null}
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ))}
            </div>
          )}
        </div>

        <CommentAttachmentPreview
          entry={selectedEntry}
          attachmentId={selectedAttachmentId}
          className={cn(
            "order-first xl:order-none",
            embedded ? "xl:sticky xl:top-0 xl:self-start" : "xl:sticky xl:top-4 xl:self-start",
          )}
          onSelectAttachment={setSelectedAttachmentId}
          onExpand={
            selectedEntry?.attachments.length ? () => setViewerOpen(true) : undefined
          }
        />
      </div>

      <AttachmentViewerModal
        entry={selectedEntry}
        attachmentId={selectedAttachmentId}
        open={viewerOpen && Boolean(selectedEntry?.attachments.length)}
        onClose={() => setViewerOpen(false)}
      />
    </div>
  );
}
