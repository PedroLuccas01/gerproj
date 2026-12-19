import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { useEffect, useMemo, useRef } from "react";
import { Alert, AppState } from "react-native";
import type { AuthUser } from "../auth/types";
import { isAllocatedToProject } from "../lib/activities";
import { clientCoords } from "../lib/geo";
import { flushPendingArrivals, stopGeofencing, syncGeofences } from "../lib/geofence";
import type { AppState as DataState, Client } from "../types";

const ASKED_KEY = "pdef-geofence-asked-at";
const ASK_AGAIN_MS = 3 * 24 * 3_600_000;

/** Empresas com localização onde o usuário tem projeto ativo. */
export function sitesForUser(state: DataState | null, user: AuthUser | null): Client[] {
  if (!state || !user?.collaboratorId) return [];
  const clientIds = new Set(
    state.projects
      .filter((project) => project.clientId && project.status !== "concluido" && project.status !== "cancelado")
      .filter((project) => user.isManagement || isAllocatedToProject(project, user.collaboratorId))
      .map((project) => project.clientId as string),
  );
  return state.clients.filter((client) => clientIds.has(client.id) && clientCoords(client));
}

function explain() {
  return new Promise<boolean>((resolve) => {
    Alert.alert(
      "Aviso de chegada na empresa",
      "Para avisar quando você chegar na empresa e perguntar se deseja iniciar a jornada, permita a localização \"o tempo todo\" na próxima tela.",
      [
        { text: "Agora não", style: "cancel", onPress: () => resolve(false) },
        { text: "Continuar", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

async function ensureBackgroundPermission() {
  const background = await Location.getBackgroundPermissionsAsync();
  if (background.granted) return true;

  const askedAt = Number((await AsyncStorage.getItem(ASKED_KEY)) ?? 0);
  if (Date.now() - askedAt < ASK_AGAIN_MS) return false;
  await AsyncStorage.setItem(ASKED_KEY, String(Date.now()));

  if (!(await explain())) return false;
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (!foreground.granted) return false;
  const next = await Location.requestBackgroundPermissionsAsync();
  return next.granted;
}

export function useGeofenceSync(state: DataState | null, user: AuthUser | null) {
  const sites = useMemo(() => sitesForUser(state, user), [state, user]);
  const signature = useMemo(
    () => sites.map((site) => `${site.id}:${site.latitude}:${site.longitude}:${site.radiusMeters}`).join("|"),
    [sites],
  );
  const sitesRef = useRef(sites);
  sitesRef.current = sites;

  useEffect(() => {
    if (!user) {
      void stopGeofencing();
      return;
    }
    if (!state) return;
    let cancelled = false;
    void (async () => {
      try {
        if (sitesRef.current.length && !(await ensureBackgroundPermission())) return;
        if (!cancelled) await syncGeofences(sitesRef.current);
      } catch {
        /* sem geofence: o início manual continua funcionando */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, state === null, signature]);

  useEffect(() => {
    if (!user) return;
    void flushPendingArrivals();
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "active") return;
      void flushPendingArrivals();
      // Permissão pode ter sido dada nas configurações do Android.
      void syncGeofences(sitesRef.current).catch(() => undefined);
    });
    return () => sub.remove();
  }, [user]);
}
