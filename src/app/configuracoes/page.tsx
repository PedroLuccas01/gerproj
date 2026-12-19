"use client";

import { SettingsPage } from "@/components/settings/SettingsPage";
import { useAuth } from "@/lib/auth";
import { canAccessCash } from "@/lib/cash-access-shared";

export default function ConfiguracoesPage() {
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
        Apenas administradores podem acessar as configurações.
      </div>
    );
  }

  return <SettingsPage />;
}
