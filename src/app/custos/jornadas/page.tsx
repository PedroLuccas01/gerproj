"use client";

import { WorkShiftsPage } from "@/components/labor/WorkShiftsPage";
import { useAuth } from "@/lib/auth";
import { canAccessCash } from "@/lib/cash-access-shared";

export default function CustosJornadasPage() {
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
        Apenas administradores podem consultar as jornadas.
      </div>
    );
  }

  return <WorkShiftsPage />;
}
