import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiRequest } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useNotifications } from "../hooks/useNotifications";
import { useSystemNotificationsBridge } from "../hooks/useSystemNotifications";
import type { AppNotification, PendingAccount } from "../lib/notifications";
import { registerRemotePushToken, unregisterRemotePushToken } from "../lib/register-push";
import {
  ensureNotificationChannels,
  requestNotificationPermission,
  syncOpenShiftNotification,
} from "../lib/system-notifications";
import { useGeofenceSync } from "../hooks/useGeofenceSync";
import type { AppState as DataState, OpenShift, SiteArrival } from "../types";

type NotificationsContextValue = {
  items: AppNotification[];
  count: number;
  loading: boolean;
  reload: () => Promise<void>;
  markRead: (notificationId?: string) => Promise<void>;
  pendingUsers: PendingAccount[];
  state: DataState | null;
  openShift: OpenShift | null;
  setOpenShift: (shift: OpenShift | null) => void;
  arrival: SiteArrival | null;
  showArrival: (arrival: SiteArrival) => void;
  dismissArrival: () => void;
};

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const notifications = useNotifications();
  const [openShift, setOpenShiftState] = useState<OpenShift | null>(null);
  const [arrival, setArrival] = useState<SiteArrival | null>(null);
  const showArrival = useCallback((next: SiteArrival) => setArrival(next), []);
  const dismissArrival = useCallback(() => setArrival(null), []);

  useGeofenceSync(notifications.state, user);

  const refreshOpenShift = useCallback(async () => {
    if (!user) {
      setOpenShiftState(null);
      await syncOpenShiftNotification(null);
      return;
    }
    try {
      const data = await apiRequest<{ open: OpenShift | null }>("/api/work-shifts?scope=mine");
      setOpenShiftState(data.open ?? null);
    } catch {
      /* keep previous */
    }
  }, [user]);

  const setOpenShift = useCallback((shift: OpenShift | null) => {
    setOpenShiftState(shift);
    void syncOpenShiftNotification(shift);
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      await ensureNotificationChannels();
      await requestNotificationPermission();
      await refreshOpenShift();
      if (active) {
        await registerRemotePushToken().catch(() => null);
      }
    })();
    const timer = setInterval(() => void refreshOpenShift(), 30_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user, refreshOpenShift]);

  useEffect(() => {
    if (user) return;
    void refreshOpenShift();
    void unregisterRemotePushToken();
  }, [user, refreshOpenShift]);

  useEffect(() => {
    if (!user) setArrival(null);
  }, [user]);

  useSystemNotificationsBridge({
    enabled: Boolean(user),
    openShift,
    items: notifications.items,
    markRead: notifications.markRead,
    onArrival: showArrival,
  });

  const value = useMemo(
    () => ({
      ...notifications,
      openShift,
      setOpenShift,
      arrival,
      showArrival,
      dismissArrival,
    }),
    [notifications, openShift, setOpenShift, arrival, showArrival, dismissArrival],
  );

  return (
    <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
  );
}

export function useNotificationsContext() {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    throw new Error("useNotificationsContext deve ser usado dentro de NotificationsProvider");
  }
  return ctx;
}
