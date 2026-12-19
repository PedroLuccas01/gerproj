import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import type { AppNotification } from "./notifications";
import type { OpenShift, SiteArrival } from "../types";
import { formatDateTimeBr } from "./dates";

export const SHIFT_NOTIFICATION_ID = "pdef-open-shift";
const SEEN_KEY = "pdef-seen-system-notifications";
const CHANNEL_SHIFT = "jornada";
const CHANNEL_ALERTS = "alertas";

/** Expo Go no Android quebra setNotificationChannelAsync (NPE) � expo/expo#53907. */
const isExpoGo = Constants.appOwnership === "expo";

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = notification.request.content.data as { kind?: string } | undefined;
    const ongoing = data?.kind === "open-shift";
    return {
      shouldShowBanner: !ongoing,
      shouldShowList: true,
      shouldPlaySound: !ongoing,
      shouldSetBadge: true,
    };
  },
});

let channelsAttempted = false;
let channelsAvailable = false;

export async function ensureNotificationChannels() {
  if (channelsAttempted || Platform.OS !== "android") {
    return channelsAvailable;
  }
  channelsAttempted = true;

  // No Expo Go o ChannelManager nativo falha; usamos o canal padrao.
  if (isExpoGo) {
    channelsAvailable = false;
    return false;
  }

  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_SHIFT, {
      name: "Jornada em andamento",
      importance: Notifications.AndroidImportance.HIGH,
      bypassDnd: false,
      enableVibrate: false,
      showBadge: false,
    });
    await Notifications.setNotificationChannelAsync(CHANNEL_ALERTS, {
      name: "Alertas do PDEF Soft",
      importance: Notifications.AndroidImportance.HIGH,
      bypassDnd: false,
      enableVibrate: true,
      showBadge: true,
    });
    channelsAvailable = true;
  } catch {
    channelsAvailable = false;
  }
  return channelsAvailable;
}

function androidChannel(channelId: string) {
  if (Platform.OS !== "android" || !channelsAvailable) return null;
  return { channelId };
}

export async function requestNotificationPermission() {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted || current.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) {
      return true;
    }
    const asked = await Notifications.requestPermissionsAsync();
    return Boolean(
      asked.granted || asked.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL,
    );
  } catch {
    return false;
  }
}

/** Converte hrefs do web para rotas do app mobile. */
export function normalizeMobileHref(href: string) {
  if (!href) return "/";
  const projectMatch = href.match(/^\/projetos\/([^/?#]+)/);
  if (projectMatch) {
    const projectId = projectMatch[1];
    if (/comentarios=1|solicitacao=/.test(href)) {
      return `/projetos/${projectId}?tab=comentarios`;
    }
    if (/cronograma/.test(href)) {
      return `/projetos/${projectId}?tab=cronograma`;
    }
    return `/projetos/${projectId}`;
  }
  if (href.startsWith("/colaboradores")) return "/colaboradores";
  if (href.startsWith("/notificacoes")) return "/notificacoes";
  if (href.startsWith("/atividades")) return "/atividades";
  if (href === "/" || href.startsWith("/entregas")) return "/";
  return href.startsWith("/") ? href : `/${href}`;
}

export async function syncOpenShiftNotification(openShift: OpenShift | null) {
  try {
    await ensureNotificationChannels();
    const allowed = await requestNotificationPermission();
    if (!allowed) return;

    if (!openShift) {
      await Notifications.dismissNotificationAsync(SHIFT_NOTIFICATION_ID).catch(() => undefined);
      await Notifications.cancelScheduledNotificationAsync(SHIFT_NOTIFICATION_ID).catch(
        () => undefined,
      );
      return;
    }

    await Notifications.scheduleNotificationAsync({
      identifier: SHIFT_NOTIFICATION_ID,
      content: {
        title: "Jornada em andamento",
        body: `${openShift.projectName}\nDesde ${formatDateTimeBr(openShift.startedAt)}`,
        data: { href: "/", kind: "open-shift", shiftId: openShift.id },
        sticky: true,
        autoDismiss: false,
        priority: Notifications.AndroidNotificationPriority.HIGH,
        ...androidChannel(CHANNEL_SHIFT),
      },
      trigger: null,
    });
  } catch {
    /* Expo Go / permissao / canal: nao quebrar o fluxo de jornada */
  }
}

export const SITE_ARRIVAL_KIND = "site-arrival";

export function siteArrivalNotificationId(clientId: string) {
  return `arrival:${clientId}`.slice(0, 120);
}

export async function notifySiteArrival(arrival: SiteArrival) {
  try {
    await ensureNotificationChannels();
    const allowed = await requestNotificationPermission();
    if (!allowed) return;
    await Notifications.scheduleNotificationAsync({
      identifier: siteArrivalNotificationId(arrival.clientId),
      content: {
        title: `Você chegou em ${arrival.clientName}`,
        body: "Deseja iniciar a jornada?",
        data: { href: "/", kind: SITE_ARRIVAL_KIND, ...arrival },
        sound: true,
        priority: Notifications.AndroidNotificationPriority.MAX,
        ...androidChannel(CHANNEL_ALERTS),
      },
      trigger: null,
    });
  } catch {
    /* sem notificação: a chegada continua registrada */
  }
}

export async function notifySiteExit(input: {
  clientName: string;
  projectName: string;
  ended: boolean;
  autoEndAt?: string;
}) {
  try {
    await ensureNotificationChannels();
    const allowed = await requestNotificationPermission();
    if (!allowed) return;
    const text = input.ended
      ? {
          title: "Jornada finalizada",
          body: `Você saiu de ${input.clientName}. A jornada em ${input.projectName} foi encerrada automaticamente.`,
        }
      : {
          title: `Você saiu de ${input.clientName}`,
          body: `A jornada em ${input.projectName} continua aberta.${
            input.autoEndAt ? ` Se não finalizar, ela será encerrada em ${formatDateTimeBr(input.autoEndAt)}.` : ""
          }`,
        };
    await Notifications.scheduleNotificationAsync({
      identifier: `exit:${input.projectName}`.slice(0, 120),
      content: {
        ...text,
        data: { href: "/", kind: "site-exit" },
        sound: true,
        priority: Notifications.AndroidNotificationPriority.HIGH,
        ...androidChannel(CHANNEL_ALERTS),
      },
      trigger: null,
    });
  } catch {
    /* sem notificação: a saída continua registrada */
  }
}

export function readSiteArrival(data: unknown): SiteArrival | null {
  const value = data as Partial<SiteArrival> & { kind?: string } | undefined;
  if (value?.kind !== SITE_ARRIVAL_KIND) return null;
  if (typeof value.clientId !== "string" || typeof value.arrivedAt !== "string") return null;
  return {
    clientId: value.clientId,
    clientName: typeof value.clientName === "string" ? value.clientName : "empresa",
    arrivedAt: value.arrivedAt,
  };
}

async function loadSeenIds() {
  try {
    const raw = await AsyncStorage.getItem(SEEN_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : []);
  } catch {
    return new Set<string>();
  }
}

async function saveSeenIds(ids: Set<string>) {
  const trimmed = [...ids].slice(-400);
  await AsyncStorage.setItem(SEEN_KEY, JSON.stringify(trimmed));
}

/**
 * Espelha alertas do app na barra do sistema.
 * No primeiro sync apenas marca como vistas (sem spam).
 */
export async function mirrorAppNotifications(items: AppNotification[]) {
  try {
    await ensureNotificationChannels();
    const allowed = await requestNotificationPermission();
    if (!allowed) return;

    const seen = await loadSeenIds();
    const firstSync = seen.size === 0;
    const currentIds = items.map((item) => item.id);

    if (firstSync) {
      for (const id of currentIds) seen.add(id);
      await saveSeenIds(seen);
      return;
    }

    const fresh = items.filter((item) => !seen.has(item.id));
    for (const item of fresh) {
      seen.add(item.id);
      try {
        await Notifications.scheduleNotificationAsync({
          identifier: `alert:${item.id}`.slice(0, 120),
          content: {
            title: item.title,
            body: item.description,
            data: {
              href: normalizeMobileHref(item.href),
              kind: "alert",
              notificationId: item.notificationId ?? null,
              id: item.id,
            },
            sound: true,
            priority:
              item.tone === "danger"
                ? Notifications.AndroidNotificationPriority.MAX
                : Notifications.AndroidNotificationPriority.HIGH,
            ...androidChannel(CHANNEL_ALERTS),
          },
          trigger: null,
        });
      } catch {
        /* ignora falha de um alerta isolado */
      }
    }

    for (const id of currentIds) seen.add(id);
    await saveSeenIds(seen);
  } catch {
    /* nao quebrar a UI */
  }
}

export function getNotificationHref(response: Notifications.NotificationResponse) {
  const data = response.notification.request.content.data as
    | { href?: string }
    | undefined;
  return normalizeMobileHref(typeof data?.href === "string" ? data.href : "/");
}
