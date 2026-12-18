"use client";

import { MyActivitiesPage } from "@/components/MyActivitiesPage";
import { useAuth } from "@/lib/auth";

export default function AtividadesPage() {
  const { hydrated } = useAuth();

  if (!hydrated) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center p-6 text-sm text-muted">
        Carregando...
      </div>
    );
  }

  return <MyActivitiesPage />;
}
