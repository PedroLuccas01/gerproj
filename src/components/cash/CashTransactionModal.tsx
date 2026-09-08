"use client";

import { Paperclip, Trash2, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { Modal } from "@/components/Modal";
import { Button, Field, Select, TextInput } from "@/components/ui";
import { COMMENT_ATTACHMENT_ACCEPT } from "@/lib/comment-attachments";
import { useFeedback } from "@/lib/feedback";
import { parseBRL } from "@/lib/format";
import type { CashAttachment, CashState, CashTransaction, CashTransactionDraft } from "@/lib/cash-types";

function emptyDraft(state: CashState): CashTransactionDraft {
  const defaultIn = state.categories.find((c) => c.active && c.flowType === "in");
  const defaultOut = state.categories.find((c) => c.active && c.flowType === "out");
  const defaultMethod = state.paymentMethods.find((m) => m.active);
  return {
    date: new Date().toISOString().slice(0, 10),
    description: "",
    categoryId: defaultIn?.id ?? "",
    paymentMethodId: defaultMethod?.id ?? "",
    documentRef: "",
    amount: 0,
    flowType: "in",
  };
}

async function uploadAttachment(transactionId: string, file: File) {
  const form = new FormData();
  form.set("file", file);
  const response = await fetch(`/api/cash/transactions/${transactionId}/attachments`, {
    method: "POST",
    body: form,
  });
  if (!response.ok) {
    const payload = (await response.json()) as { error?: string };
    throw new Error(payload.error ?? "Falha ao enviar anexo");
  }
  return (await response.json()) as CashAttachment;
}

export function CashTransactionModal({
  open,
  onClose,
  editing,
  state,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing: CashTransaction | null;
  state: CashState;
  onSaved: () => Promise<void>;
}) {
  const { notify } = useFeedback();
  const [draft, setDraft] = useState<CashTransactionDraft>(() => emptyDraft(state));
  const [amountText, setAmountText] = useState("");
  const [saving, setSaving] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [existingAttachments, setExistingAttachments] = useState<CashAttachment[]>([]);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setDraft({
        date: editing.date,
        description: editing.description,
        categoryId: editing.categoryId,
        paymentMethodId: editing.paymentMethodId,
        documentRef: editing.documentRef,
        amount: editing.amount,
        flowType: editing.flowType,
      });
      setAmountText(editing.amount.toLocaleString("pt-BR", { minimumFractionDigits: 2 }));
      setExistingAttachments(editing.attachments);
    } else {
      setDraft(emptyDraft(state));
      setAmountText("");
      setExistingAttachments([]);
    }
    setPendingFiles([]);
  }, [open, editing, state]);

  const categories = state.categories.filter(
    (c) => c.active && c.flowType === draft.flowType,
  );

  async function removeAttachment(attachmentId: string) {
    if (!editing) return;
    const response = await fetch(
      `/api/cash/transactions/${editing.id}/attachments/${attachmentId}`,
      { method: "DELETE" },
    );
    if (!response.ok) throw new Error("Não foi possível remover anexo");
    setExistingAttachments((prev) => prev.filter((item) => item.id !== attachmentId));
  }

  async function save() {
    if (saving) return;
    const amount = parseBRL(amountText);
    if (amount <= 0) {
      notify({ type: "error", title: "Informe um valor maior que zero" });
      return;
    }
    const payload = { ...draft, amount };
    setSaving(true);
    try {
      let transactionId = editing?.id;
      const response = await fetch(
        editing ? `/api/cash/transactions/${editing.id}` : "/api/cash/transactions",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        throw new Error(body.error ?? "Não foi possível salvar");
      }
      const saved = (await response.json()) as CashTransaction;
      transactionId = saved.id;

      const totalAttachments = existingAttachments.length + pendingFiles.length;
      if (totalAttachments > 2) {
        throw new Error("Cada lançamento aceita no máximo 2 anexos.");
      }

      for (const file of pendingFiles) {
        await uploadAttachment(transactionId, file);
      }

      await onSaved();
      onClose();
      notify({
        type: "success",
        title: editing ? "Lançamento atualizado" : "Lançamento criado",
      });
    } catch (error) {
      notify({
        type: "error",
        title: "Não foi possível salvar",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? "Editar lançamento" : "Novo lançamento"}
      wide
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={saving} onClick={() => void save()}>
            {saving ? "Salvando..." : "Salvar"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Data" required>
          <TextInput
            type="date"
            value={draft.date}
            onChange={(e) => setDraft({ ...draft, date: e.target.value })}
          />
        </Field>
        <Field label="Tipo" required>
          <Select
            value={draft.flowType}
            onChange={(e) => {
              const flowType = e.target.value as "in" | "out";
              const firstCategory = state.categories.find(
                (c) => c.active && c.flowType === flowType,
              );
              setDraft({
                ...draft,
                flowType,
                categoryId: firstCategory?.id ?? "",
              });
            }}
          >
            <option value="in">Entrada</option>
            <option value="out">Saída</option>
          </Select>
        </Field>
        <Field label="Descrição">
          <TextInput
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            placeholder="Ex.: Recebimento Cliente X"
          />
        </Field>
        <Field label="Valor" required>
          <TextInput
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            placeholder="0,00"
          />
        </Field>
        <Field label="Categoria" required>
          <Select
            value={draft.categoryId}
            onChange={(e) => setDraft({ ...draft, categoryId: e.target.value })}
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Forma de pagamento" required>
          <Select
            value={draft.paymentMethodId}
            onChange={(e) => setDraft({ ...draft, paymentMethodId: e.target.value })}
          >
            {state.paymentMethods
              .filter((m) => m.active)
              .map((method) => (
                <option key={method.id} value={method.id}>
                  {method.name}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Documento / NF">
          <TextInput
            value={draft.documentRef}
            onChange={(e) => setDraft({ ...draft, documentRef: e.target.value })}
          />
        </Field>
        <Field label="Anexos (até 2)">
          <div className="space-y-2">
            {existingAttachments.map((attachment) => (
              <div
                key={attachment.id}
                className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm"
              >
                <a
                  href={attachment.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 truncate text-ink hover:underline"
                >
                  <Paperclip className="h-4 w-4 shrink-0" />
                  {attachment.name}
                </a>
                {editing ? (
                  <button
                    type="button"
                    className="rounded p-1 text-muted hover:text-red-600"
                    onClick={() => void removeAttachment(attachment.id).catch(() => undefined)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            ))}
            {pendingFiles.map((file, index) => (
              <div
                key={`${file.name}-${index}`}
                className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm"
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <Paperclip className="h-4 w-4" />
                  {file.name}
                </span>
                <button
                  type="button"
                  className="rounded p-1 text-muted hover:text-red-600"
                  onClick={() =>
                    setPendingFiles((prev) => prev.filter((_, itemIndex) => itemIndex !== index))
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            {existingAttachments.length + pendingFiles.length < 2 ? (
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-line px-3 py-2 text-sm text-muted hover:bg-hover">
                <Upload className="h-4 w-4" />
                Adicionar arquivo
                <input
                  type="file"
                  className="hidden"
                  accept={COMMENT_ATTACHMENT_ACCEPT}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    setPendingFiles((prev) => [...prev, file].slice(0, 2 - existingAttachments.length));
                  }}
                />
              </label>
            ) : null}
          </div>
        </Field>
      </div>
    </Modal>
  );
}
