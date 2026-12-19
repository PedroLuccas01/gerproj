import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState, type AppStateStatus } from "react-native";
import type { AppNotification } from "../lib/notifications";
import {
  getNotificationHref,
  mirrorAppNotifications,
  readSiteArrival,
  siteArrivalNotificationId,
  syncOpenShiftNotification,
} from "../lib/system-notifications";
import type { OpenShift, SiteArrival } from "../types";

/** Respostas já tratadas (a última resposta persiste entre montagens). */
const handledResponses = new Set<string>();
const ARRIVAL_PROMPT_MAX_AGE_MS = 8 * 3_600_000;

function responseKey(response: Notifications.NotificationResponse) {
  return `${response.notification.request.identifier}:${response.notification.date}:${response.actionIdentifier}`;
}

export function useSystemNotificationsBridge(input: {
  enabled: boolean;
  openShift: OpenShift | null;
  items: AppNotification[];
  markRead: (notificationId?: string) => Promise<void>;
  onArrival: (arrival: SiteArrival) => void;
}) {
  const router = useRouter();
  const { enabled, openShift, items, markRead, onArrival } = input;
  const onArrivalRef = useRef(onArrival);
  onArrivalRef.current = onArrival;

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
    if (!enabled) return;

    function handle(response: Notifications.NotificationResponse) {
      const key = responseKey(response);
      if (handledResponses.has(key)) return;
      handledResponses.add(key);

      void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);

      const data = response.notification.request.content.data;
      const arrival = readSiteArrival(data);
      if (arrival) {
        if (Date.now() - new Date(arrival.arrivedAt).getTime() > ARRIVAL_PROMPT_MAX_AGE_MS) return;
        router.push("/" as never);
        onArrivalRef.current(arrival);
        void Notifications.dismissNotificationAsync(siteArrivalNotificationId(arrival.clientId)).catch(
          () => undefined,
        );
        return;
      }

      const notificationId = (data as { notificationId?: string | null } | undefined)?.notificationId;
      if (notificationId) void markRead(notificationId);
      router.push(getNotificationHref(response) as never);
    }

    const received = Notifications.addNotificationResponseReceivedListener(handle);

    // App aberto: a chegada já abre o popup, sem precisar tocar na notificação.
    const foreground = Notifications.addNotificationReceivedListener((notification) => {
      const arrival = readSiteArrival(notification.request.content.data);
      if (!arrival || AppState.currentState !== "active") return;
      onArrivalRef.current(arrival);
    });

    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) handle(response);
    });

    return () => {
      received.remove();
      foreground.remove();
    };
  }, [router, markRead, enabled]);
}
