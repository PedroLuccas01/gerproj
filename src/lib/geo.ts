import type { ClientAddress } from "@/lib/types";

export const DEFAULT_RADIUS_METERS = 200;
const MIN_RADIUS = 50;
const MAX_RADIUS = 5000;

export type CepResult = {
  cep: string;
  street: string;
  district: string;
  city: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
};

export function onlyDigits(value: string | null | undefined) {
  return (value ?? "").replace(/\D/g, "");
}

export function formatCep(value: string) {
  const digits = onlyDigits(value).slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

export function distanceMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

function finiteOrNull(value: unknown) {
  const num = typeof value === "string" ? Number(value) : value;
  return typeof num === "number" && Number.isFinite(num) ? num : null;
}

async function fetchJson(url: string, timeoutMs = 6000) {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "PDEF-Soft/1.0 (gerproj.vercel.app)" },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!response.ok) return null;
  return (await response.json()) as unknown;
}

export async function lookupCep(raw: string): Promise<CepResult | null> {
  const cep = onlyDigits(raw);
  if (cep.length !== 8) return null;

  try {
    const data = (await fetchJson(`https://viacep.com.br/ws/${cep}/json/`)) as {
      erro?: boolean | string;
      logradouro?: string;
      bairro?: string;
      localidade?: string;
      uf?: string;
    } | null;
    if (data && !data.erro && data.localidade) {
      return {
        cep: formatCep(cep),
        street: data.logradouro ?? "",
        district: data.bairro ?? "",
        city: data.localidade ?? "",
        state: data.uf ?? "",
        latitude: null,
        longitude: null,
      };
    }
  } catch {
    /* tenta BrasilAPI */
  }

  try {
    const data = (await fetchJson(`https://brasilapi.com.br/api/cep/v2/${cep}`)) as {
      street?: string;
      neighborhood?: string;
      city?: string;
      state?: string;
      location?: { coordinates?: { latitude?: string; longitude?: string } };
    } | null;
    if (data?.city) {
      return {
        cep: formatCep(cep),
        street: data.street ?? "",
        district: data.neighborhood ?? "",
        city: data.city ?? "",
        state: data.state ?? "",
        latitude: finiteOrNull(data.location?.coordinates?.latitude),
        longitude: finiteOrNull(data.location?.coordinates?.longitude),
      };
    }
  } catch {
    /* sem resultado */
  }
  return null;
}

async function nominatim(params: Record<string, string>) {
  const query = new URLSearchParams({ format: "jsonv2", limit: "1", countrycodes: "br", ...params });
  const data = (await fetchJson(`https://nominatim.openstreetmap.org/search?${query}`, 8000)) as
    | { lat?: string; lon?: string }[]
    | null;
  const first = Array.isArray(data) ? data[0] : null;
  const latitude = finiteOrNull(first?.lat);
  const longitude = finiteOrNull(first?.lon);
  return latitude != null && longitude != null ? { latitude, longitude } : null;
}

/** Converte endereço em coordenadas; do mais preciso (rua + número) ao mais genérico (CEP). */
export async function geocodeAddress(address: Pick<ClientAddress, "cep" | "street" | "number" | "district" | "city" | "state">) {
  const city = address.city.trim();
  const state = address.state.trim();
  const street = [address.street.trim(), address.number.trim()].filter(Boolean).join(", ");
  const cep = onlyDigits(address.cep);
  try {
    if (street && city) {
      const hit = await nominatim({ street, city, state, country: "Brasil" });
      if (hit) return hit;
    }
    if (address.street.trim() && city) {
      const hit = await nominatim({ street: address.street.trim(), city, state, country: "Brasil" });
      if (hit) return hit;
    }
    if (cep.length === 8) {
      const viaCep = await lookupCep(cep);
      if (viaCep?.latitude != null && viaCep.longitude != null) {
        return { latitude: viaCep.latitude, longitude: viaCep.longitude };
      }
      const hit = await nominatim({ postalcode: formatCep(cep), country: "Brasil" });
      if (hit) return hit;
    }
    if (address.district.trim() && city) {
      const hit = await nominatim({ q: `${address.district.trim()}, ${city}, ${state}, Brasil` });
      if (hit) return hit;
    }
  } catch {
    /* geocodificação é opcional */
  }
  return null;
}

type AddressInput = Partial<ClientAddress> | null | undefined;

function text(value: unknown, max = 160) {
  return typeof value === "string" ? value.trim().slice(0, max) : undefined;
}

/** Normaliza os campos de endereço recebidos da API (só os enviados). */
export function readAddressPatch(input: AddressInput) {
  const patch: Partial<ClientAddress> = {};
  if (!input) return patch;
  const cep = text(input.cep, 9);
  if (cep !== undefined) patch.cep = formatCep(cep);
  const street = text(input.street);
  if (street !== undefined) patch.street = street;
  const number = text(input.number, 20);
  if (number !== undefined) patch.number = number;
  const complement = text(input.complement);
  if (complement !== undefined) patch.complement = complement;
  const district = text(input.district);
  if (district !== undefined) patch.district = district;
  const city = text(input.city);
  if (city !== undefined) patch.city = city;
  const state = text(input.state, 2);
  if (state !== undefined) patch.state = state.toUpperCase();
  if (input.latitude !== undefined) patch.latitude = finiteOrNull(input.latitude);
  if (input.longitude !== undefined) patch.longitude = finiteOrNull(input.longitude);
  if (input.radiusMeters !== undefined) {
    const radius = finiteOrNull(input.radiusMeters);
    patch.radiusMeters = radius == null ? DEFAULT_RADIUS_METERS : Math.round(Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, radius)));
  }
  return patch;
}

/** Sem coordenadas informadas, tenta geocodificar o endereço salvo. */
export async function resolveCoordinates(address: ClientAddress) {
  if (address.latitude != null && address.longitude != null) {
    return { latitude: address.latitude, longitude: address.longitude };
  }
  const hasAddress = Boolean(address.city.trim() || onlyDigits(address.cep).length === 8);
  if (!hasAddress) return { latitude: null, longitude: null };
  const hit = await geocodeAddress(address);
  return hit ?? { latitude: null, longitude: null };
}
