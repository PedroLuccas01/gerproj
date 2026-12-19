import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useAppData } from "./useAppData";
import {
  buildLocalNotifications,
  mergeNotifications,
  type AppNotification,
  type PendingAccount,
} from "../lib/notifications";

export function useNotifications() {
  const { user } = useAuth();
  const { state, reload } = useAppData(Boolean(user));
  const [pendingUsers, setPendingUsers] = useState<PendingAccount[]>([]);
  const [historyItems, setHistoryItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const jobs: Promise<void>[] = [];
      jobs.push(
        (async () => {
          const data = await apiRequest<{ items: AppNotification[] }>("/api/notifications");
          setHistoryItems(data.items ?? []);
        })().catch(() => setHistoryItems([])),
      );
      if (user.isManagement) {
        jobs.push(
          (async () => {
            const data = await apiRequest<{ users: PendingAccount[] }>("/api/users");
            setPendingUsers((data.users ?? []).filter((item) => item.status === "pending"));
          })().catch(() => setPendingUsers([])),
        );
      } else {
        setPendingUsers([]);
      }
      await Promise.all(jobs);
      await reload();
    } finally {
      setLoading(false);
    }
  }, [user, reload]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 45_000);
    return () => clearInterval(timer);
  }, [load]);

  const items = useMemo(
    () =>
      mergeNotifications(
        buildLocalNotifications({
          isManagement: Boolean(user?.isManagement),
          collaboratorId: user?.collaboratorId ?? null,
          projects: state?.projects ?? [],
          tasks: state?.tasks ?? [],
          pendingUsers,
        }),
        historyItems,
      ),
    [user?.isManagement, user?.collaboratorId, state?.projects, state?.tasks, pendingUsers, historyItems],
  );

  async function markRead(notificationId?: string) {
    if (!notificationId) return;
    try {
      await apiRequest("/api/notifications/read", {
        method: "POST",
        body: { ids: [notificationId] },
      });
      setHistoryItems((prev) => prev.filter((item) => item.notificationId !== notificationId));
    } catch {
      /* ignore */
    }
  }

  return { items, count: items.length, loading, reload: load, markRead, pendingUsers, state };
}
