import * as Location from "expo-location";
import type { Client } from "../types";

export const DEFAULT_RADIUS_METERS = 200;
/** Android não dispara geofence com confiabilidade abaixo de ~100 m. */
export const MIN_GEOFENCE_RADIUS = 100;

export type Coords = { latitude: number; longitude: number };

export function clientCoords(client: Client | null | undefined): Coords | null {
  if (!client) return null;
  const { latitude, longitude } = client;
  if (typeof latitude !== "number" || typeof longitude !== "number") return null;
  return { latitude, longitude };
}

export function clientRadius(client: Client) {
  return client.radiusMeters && client.radiusMeters > 0 ? client.radiusMeters : DEFAULT_RADIUS_METERS;
}

export function distanceMeters(a: Coords, b: Coords) {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

export function formatDistance(meters: number) {
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`;
}

function withTimeout<T>(promise: Promise<T>, ms: number) {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

/** Posição atual (ou a última conhecida). Retorna null sem permissão ou sem sinal. */
export async function getCurrentCoords(options: { ask?: boolean } = {}): Promise<Coords | null> {
  try {
    let permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted && options.ask !== false && permission.canAskAgain) {
      permission = await Location.requestForegroundPermissionsAsync();
    }
    if (!permission.granted) return null;

    const current = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      10_000,
    );
    const position = current ?? (await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 }));
    if (!position) return null;
    return { latitude: position.coords.latitude, longitude: position.coords.longitude };
  } catch {
    return null;
  }
}
