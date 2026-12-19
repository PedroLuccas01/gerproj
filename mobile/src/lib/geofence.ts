import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { apiRequest, getToken } from "../api/client";
import type { Client, OpenShift, SiteArrival } from "../types";
import { clientCoords, clientRadius, MIN_GEOFENCE_RADIUS } from "./geo";
import { notifySiteArrival } from "./system-notifications";

export const GEOFENCE_TASK = "pdef-site-geofence";

const SITES_KEY = "pdef-geofence-sites";
const SITES_SIGNATURE_KEY = "pdef-geofence-signature";
const PRESENCE_KEY = "pdef-geofence-presence";
const PENDING_KEY = "pdef-geofence-pending";
const LAST_ARRIVAL_KEY = "pdef-geofence-last-arrival";

/** Evita repetir o aviso quando o GPS oscila na borda da cerca. */
const RENOTIFY_MS = 30 * 60_000;
/** Ao registrar a cerca dentro do local, o Android dispara "entrada"; ignora se já estava dentro. */
const STILL_INSIDE_MS = 12 * 3_600_000;

type Presence = Record<string, { inside: boolean; enteredAt: number; notifiedAt: number }>;

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function writeJson(key: string, value: unknown) {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

async function postArrival(arrival: SiteArrival) {
  await apiRequest("/api/site-arrivals", {
    method: "POST",
    body: { clientId: arrival.clientId, arrivedAt: arrival.arrivedAt },
  });
}

/** Reenvia chegadas que não subiram por falta de rede. */
export async function flushPendingArrivals() {
  const pending = await readJson<SiteArrival[]>(PENDING_KEY, []);
  if (!pending.length || !(await getToken())) return;
  const left: SiteArrival[] = [];
  for (const arrival of pending) {
    try {
      await postArrival(arrival);
    } catch {
      left.push(arrival);
    }
  }
  await writeJson(PENDING_KEY, left.slice(-20));
}

async function hasOpenShift() {
  try {
    const data = await apiRequest<{ open: OpenShift | null }>("/api/work-shifts?scope=mine");
    return Boolean(data.open);
  } catch {
    return false;
  }
}

export async function getLastSiteArrival(clientId: string) {
  const last = await readJson<Record<string, SiteArrival>>(LAST_ARRIVAL_KEY, {});
  return last[clientId] ?? null;
}

async function handleEnter(clientId: string) {
  if (!(await getToken())) return;
  const now = Date.now();
  const presence = await readJson<Presence>(PRESENCE_KEY, {});
  const current = presence[clientId];
  if (current?.inside && now - current.enteredAt < STILL_INSIDE_MS) return;
  if (current && now - current.notifiedAt < RENOTIFY_MS) {
    presence[clientId] = { ...current, inside: true };
    await writeJson(PRESENCE_KEY, presence);
    return;
  }
  presence[clientId] = { inside: true, enteredAt: now, notifiedAt: now };
  await writeJson(PRESENCE_KEY, presence);

  const sites = await readJson<Record<string, string>>(SITES_KEY, {});
  const arrival: SiteArrival = {
    clientId,
    clientName: sites[clientId] ?? "empresa",
    arrivedAt: new Date(now).toISOString(),
  };
  const last = await readJson<Record<string, SiteArrival>>(LAST_ARRIVAL_KEY, {});
  last[clientId] = arrival;
  await writeJson(LAST_ARRIVAL_KEY, last);

  try {
    await postArrival(arrival);
  } catch {
    const pending = await readJson<SiteArrival[]>(PENDING_KEY, []);
    await writeJson(PENDING_KEY, [...pending, arrival].slice(-20));
  }

  if (await hasOpenShift()) return;
  await notifySiteArrival(arrival);
}

async function handleExit(clientId: string) {
  const presence = await readJson<Presence>(PRESENCE_KEY, {});
  const current = presence[clientId];
  if (!current) return;
  presence[clientId] = { ...current, inside: false };
  await writeJson(PRESENCE_KEY, presence);
}

TaskManager.defineTask<{ eventType: Location.GeofencingEventType; region: Location.LocationRegion }>(
  GEOFENCE_TASK,
  async ({ data, error }) => {
    if (error || !data?.region?.identifier) return;
    try {
      if (data.eventType === Location.GeofencingEventType.Enter) {
        await handleEnter(data.region.identifier);
      } else if (data.eventType === Location.GeofencingEventType.Exit) {
        await handleExit(data.region.identifier);
      }
    } catch {
      /* tarefa em segundo plano não pode derrubar o app */
    }
  },
);

export async function stopGeofencing() {
  try {
    if (await Location.hasStartedGeofencingAsync(GEOFENCE_TASK)) {
      await Location.stopGeofencingAsync(GEOFENCE_TASK);
    }
  } catch {
    /* ignore */
  }
  await AsyncStorage.multiRemove([SITES_SIGNATURE_KEY, PRESENCE_KEY]).catch(() => undefined);
}

export async function hasBackgroundLocation() {
  try {
    const permission = await Location.getBackgroundPermissionsAsync();
    return permission.granted;
  } catch {
    return false;
  }
}

/** Registra uma cerca por empresa com coordenadas. Só reinicia quando as empresas mudam. */
export async function syncGeofences(clients: Client[]) {
  const regions: Location.LocationRegion[] = [];
  const names: Record<string, string> = {};
  for (const client of clients) {
    const coords = clientCoords(client);
    if (!coords) continue;
    regions.push({
      identifier: client.id,
      latitude: coords.latitude,
      longitude: coords.longitude,
      radius: Math.max(MIN_GEOFENCE_RADIUS, clientRadius(client)),
      notifyOnEnter: true,
      notifyOnExit: true,
    });
    names[client.id] = client.name;
  }
  await writeJson(SITES_KEY, names);

  if (!regions.length) {
    await stopGeofencing();
    return;
  }
  if (!(await hasBackgroundLocation())) return;

  const signature = JSON.stringify(regions.slice(0, 100));
  const started = await Location.hasStartedGeofencingAsync(GEOFENCE_TASK).catch(() => false);
  const previous = await AsyncStorage.getItem(SITES_SIGNATURE_KEY);
  if (started && previous === signature) return;

  await Location.startGeofencingAsync(GEOFENCE_TASK, regions.slice(0, 100));
  await AsyncStorage.setItem(SITES_SIGNATURE_KEY, signature);
}
