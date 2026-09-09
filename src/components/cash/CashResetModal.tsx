"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/Modal";
import { Button, Field, TextInput } from "@/components/ui";

export function CashResetModal({
  open,
  onClose,
  transactionCount,
  onReset,
}: {
  open: boolean;
  onClose: () => void;
  transactionCount: number;
  onReset: (password: string) => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function handleClose() {
    if (submitting) return;
    setPassword("");
    setError("");
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!password.trim() || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      await onReset(password);
      setPassword("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível zerar os registros.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Zerar registros do caixa"
      subtitle="Esta ação remove todos os lançamentos e anexos, zera o saldo inicial e restaura categorias e formas de pagamento padrão. A operação será registrada no histórico."
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="cash-reset-form"
            className="bg-red-600 hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500"
            disabled={submitting || !password.trim()}
          >
            {submitting ? "Zerando..." : "ZERAR REGISTROS CAIXA"}
          </Button>
        </>
      }
    >
      <form id="cash-reset-form" className="space-y-4" onSubmit={(event) => void submit(event)}>
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          Serão removidos{" "}
          <strong>{transactionCount} lançamento{transactionCount === 1 ? "" : "s"}</strong> do
          controle de caixa. Não é possível desfazer.
        </p>
        <Field label="Sua senha de login" required>
          <TextInput
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Confirme com a senha da sua conta"
            autoFocus
          />
        </Field>
        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      </form>
    </Modal>
  );
}
