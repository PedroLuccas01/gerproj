import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { apiRequest } from "../api/client";
import {
  ensureNotificationChannels,
  requestNotificationPermission,
} from "./system-notifications";

/** Expo Go no Android nao gera push remoto (SDK 53+). */
export function canRegisterRemotePush() {
  if (Platform.OS === "android" && Constants.appOwnership === "expo") {
    return false;
  }
  return true;
}

export async function registerRemotePushToken() {
  if (!canRegisterRemotePush()) return null;

  await ensureNotificationChannels();
  const allowed = await requestNotificationPermission();
  if (!allowed) return null;

  const projectId =
    Constants.easConfig?.projectId ??
    (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;

  if (!projectId) {
    console.warn("[push] projectId EAS ausente no app.json");
    return null;
  }

  const push = await Notifications.getExpoPushTokenAsync({ projectId });
  const token = push.data?.trim();
  if (!token) return null;

  await apiRequest("/api/devices/push-token", {
    method: "POST",
    body: {
      token,
      platform: Platform.OS,
      deviceName: Platform.OS,
    },
  });

  return token;
}

export async function unregisterRemotePushToken(token?: string | null) {
  if (!token && !canRegisterRemotePush()) return;
  try {
    await apiRequest("/api/devices/push-token", {
      method: "DELETE",
      body: token ? { token } : {},
    });
  } catch {
    /* ignore */
  }
}
