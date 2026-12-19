import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { apiRequest, getToken } from "../api/client";
import type { Client, OpenShift, SiteArrival, SiteExit, SiteExitResult } from "../types";
import { clientCoords, clientRadius, distanceMeters, MIN_GEOFENCE_RADIUS, type Coords } from "./geo";
import { notifySiteArrival, notifySiteExit, syncOpenShiftNotification } from "./system-notifications";

export const GEOFENCE_TASK = "pdef-site-geofence";

const SITES_KEY = "pdef-geofence-sites";
const AREAS_KEY = "pdef-geofence-areas";
const SITES_SIGNATURE_KEY = "pdef-geofence-signature";
const PRESENCE_KEY = "pdef-geofence-presence";
const PENDING_KEY = "pdef-geofence-pending";
const PENDING_EXITS_KEY = "pdef-geofence-pending-exits";
const LAST_ARRIVAL_KEY = "pdef-geofence-last-arrival";

type Area = Coords & { radius: number };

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

async function postExit(exit: SiteExit) {
  return apiRequest<SiteExitResult>("/api/site-exits", { method: "POST", body: exit });
}

async function queueArrival(arrival: SiteArrival) {
  const pending = await readJson<SiteArrival[]>(PENDING_KEY, []);
  await writeJson(PENDING_KEY, [...pending, arrival].slice(-20));
}

async function queueExit(exit: SiteExit) {
  const pending = await readJson<SiteExit[]>(PENDING_EXITS_KEY, []);
  await writeJson(PENDING_EXITS_KEY, [...pending, exit].slice(-20));
}

/** Reenvia chegadas e saídas que não subiram por falta de rede, na ordem em que aconteceram. */
export async function flushPendingArrivals() {
  const arrivals = await readJson<SiteArrival[]>(PENDING_KEY, []);
  const exits = await readJson<SiteExit[]>(PENDING_EXITS_KEY, []);
  if ((!arrivals.length && !exits.length) || !(await getToken())) return;
  const events = [
    ...arrivals.map((item) => ({ at: item.arrivedAt, arrival: item, exit: null })),
    ...exits.map((item) => ({ at: item.exitedAt, arrival: null, exit: item })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const leftArrivals: SiteArrival[] = [];
  const leftExits: SiteExit[] = [];
  for (const event of events) {
    try {
      if (event.arrival) await postArrival(event.arrival);
      else if (event.exit) await postExit(event.exit);
    } catch {
      if (event.arrival) leftArrivals.push(event.arrival);
      else if (event.exit) leftExits.push(event.exit);
    }
  }
  await writeJson(PENDING_KEY, leftArrivals.slice(-20));
  await writeJson(PENDING_EXITS_KEY, leftExits.slice(-20));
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
    // Voltou logo depois de sair: o servidor desfaz a saída da jornada aberta.
    const back: SiteArrival = { clientId, clientName: "", arrivedAt: new Date(now).toISOString() };
    await postArrival(back).catch(() => queueArrival(back));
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
    await queueArrival(arrival);
  }

  if (await hasOpenShift()) return;
  await notifySiteArrival(arrival);
}

async function currentFix() {
  try {
    const position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 15_000)),
    ]);
    if (!position) return null;
    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy ?? Infinity,
    };
  } catch {
    return null;
  }
}

/** Oscilação do GPS dispara "saída" sem o aparelho ter saído; uma leitura precisa dentro do raio desmente. */
async function stillInside(clientId: string) {
  const areas = await readJson<Record<string, Area>>(AREAS_KEY, {});
  const area = areas[clientId];
  if (!area) return false;
  const fix = await currentFix();
  if (!fix || fix.accuracy > area.radius) return false;
  return distanceMeters(fix, area) + fix.accuracy / 2 <= area.radius;
}

async function handleExit(clientId: string) {
  const presence = await readJson<Presence>(PRESENCE_KEY, {});
  const current = presence[clientId];
  // O Android dispara "saída" ao registrar a cerca com o aparelho fora; só vale após uma entrada.
  if (!current?.inside) return;
  if (await stillInside(clientId)) return;
  presence[clientId] = { ...current, inside: false };
  await writeJson(PRESENCE_KEY, presence);
  if (!(await getToken())) return;

  const exit: SiteExit = {
    clientId,
    exitedAt: new Date().toISOString(),
    utcOffset: new Date().getTimezoneOffset(),
  };
  let result: SiteExitResult;
  try {
    result = await postExit(exit);
  } catch {
    await queueExit(exit);
    return;
  }
  if (result.action === "none") return;

  const sites = await readJson<Record<string, string>>(SITES_KEY, {});
  const clientName = sites[clientId] ?? "empresa";
  if (result.action === "ended") {
    await syncOpenShiftNotification(null);
    await notifySiteExit({ clientName, projectName: result.projectName, ended: true });
  } else {
    await notifySiteExit({
      clientName,
      projectName: result.projectName,
      ended: false,
      autoEndAt: result.autoEndAt,
    });
  }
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
  const areas: Record<string, Area> = {};
  for (const client of clients) {
    const coords = clientCoords(client);
    if (!coords) continue;
    const radius = Math.max(MIN_GEOFENCE_RADIUS, clientRadius(client));
    regions.push({
      identifier: client.id,
      latitude: coords.latitude,
      longitude: coords.longitude,
      radius,
      notifyOnEnter: true,
      notifyOnExit: true,
    });
    names[client.id] = client.name;
    areas[client.id] = { ...coords, radius };
  }
  await writeJson(SITES_KEY, names);
  await writeJson(AREAS_KEY, areas);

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
