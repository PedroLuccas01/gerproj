"use client";

import { Suspense } from "react";
import { useAuth } from "@/lib/auth";
import { canAccessCash } from "@/lib/cash-access-shared";
import { CashPageClient } from "@/components/cash/CashPageClient";

function CaixaContent() {
  const { user, hydrated } = useAuth();

  if (!hydrated) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center p-6 text-sm text-muted">
        Carregando...
      </div>
    );
  }

  if (!canAccessCash(user)) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center p-6 text-sm text-muted">
        Apenas administradores podem acessar o controle de caixa.
      </div>
    );
  }

  return <CashPageClient />;
}

export default function CaixaPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center p-6 text-sm text-muted">
          Carregando...
        </div>
      }
    >
      <CaixaContent />
    </Suspense>
  );
}
