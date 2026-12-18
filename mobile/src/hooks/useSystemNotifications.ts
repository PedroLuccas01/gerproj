import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { AppState, type AppStateStatus } from "react-native";
import type { AppNotification } from "../lib/notifications";
import {
  getNotificationHref,
  mirrorAppNotifications,
  syncOpenShiftNotification,
} from "../lib/system-notifications";
import type { OpenShift } from "../types";

export function useSystemNotificationsBridge(input: {
  enabled: boolean;
  openShift: OpenShift | null;
  items: AppNotification[];
  markRead: (notificationId?: string) => Promise<void>;
}) {
  const router = useRouter();
  const { enabled, openShift, items, markRead } = input;

  useEffect(() => {
    if (!enabled) {
      void syncOpenShiftNotification(null);
      return;
    }
    void syncOpenShiftNotification(openShift);
  }, [enabled, openShift]);

  useEffect(() => {
    if (!enabled) return;
    void mirrorAppNotifications(items);
  }, [enabled, items]);

  useEffect(() => {
    if (!enabled) return;

    function onAppState(next: AppStateStatus) {
      if (next === "active") {
        void syncOpenShiftNotification(openShift);
      }
    }

    const sub = AppState.addEventListener("change", onAppState);
    const timer = setInterval(() => {
      void syncOpenShiftNotification(openShift);
    }, 60_000);

    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [enabled, openShift]);

  useEffect(() => {
    const received = Notifications.addNotificationResponseReceivedListener((response) => {
      const href = getNotificationHref(response);
      const data = response.notification.request.content.data as
        | { notificationId?: string | null }
        | undefined;
      if (data?.notificationId) {
        void markRead(data.notificationId);
      }
      router.push(href as never);
    });

    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (!response || !enabled) return;
      const href = getNotificationHref(response);
      router.push(href as never);
    });

    return () => {
      received.remove();
    };
  }, [router, markRead, enabled]);
}
