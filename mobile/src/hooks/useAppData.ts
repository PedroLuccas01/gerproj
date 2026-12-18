import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import type { AppState, OpenShift } from "../types";

export function useAppData(enabled = true) {
  const [state, setState] = useState<AppState | null>(null);
  const [openShift, setOpenShift] = useState<OpenShift | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [appState, shift] = await Promise.all([
        apiRequest<AppState>("/api/state"),
        apiRequest<{ open: OpenShift | null }>("/api/work-shifts?scope=mine"),
      ]);
      setState(appState);
      setOpenShift(shift.open ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar");
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { state, openShift, setOpenShift, loading, error, reload };
}
