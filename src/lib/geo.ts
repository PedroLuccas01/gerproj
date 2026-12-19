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

export type GeocodeAlternative = {
  label: string;
  district: string;
  cep: string;
  latitude: number;
  longitude: number;
};

export type GeocodeResult = {
  latitude: number;
  longitude: number;
  alternatives: GeocodeAlternative[];
};

type CepAnchor = {
  cep: string;
  street: string;
  district: string;
  city: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
  streetLevel: boolean;
};

type Candidate = {
  source: "esri" | "osm";
  latitude: number;
  longitude: number;
  addrType: "PointAddress" | "StreetAddress" | "StreetName" | "Locality";
  street: string;
  houseNumber: string;
  district: string;
  city: string;
  state: string;
  postal: string;
  rawScore: number;
  label: string;
};

const UF_NAMES: Record<string, string> = {
  AC: "acre",
  AL: "alagoas",
  AP: "amapa",
  AM: "amazonas",
  BA: "bahia",
  CE: "ceara",
  DF: "distrito federal",
  ES: "espirito santo",
  GO: "goias",
  MA: "maranhao",
  MT: "mato grosso",
  MS: "mato grosso do sul",
  MG: "minas gerais",
  PA: "para",
  PB: "paraiba",
  PR: "parana",
  PE: "pernambuco",
  PI: "piaui",
  RJ: "rio de janeiro",
  RN: "rio grande do norte",
  RS: "rio grande do sul",
  RO: "rondonia",
  RR: "roraima",
  SC: "santa catarina",
  SP: "sao paulo",
  SE: "sergipe",
  TO: "tocantins",
};

const STREET_TYPE_MAP: Record<string, string> = {
  rua: "rua",
  r: "rua",
  avenida: "avenida",
  av: "avenida",
  travessa: "travessa",
  tv: "travessa",
  trv: "travessa",
  alameda: "alameda",
  al: "alameda",
  estrada: "estrada",
  est: "estrada",
  rodovia: "rodovia",
  rod: "rodovia",
  praca: "praca",
  pc: "praca",
  pca: "praca",
  beco: "beco",
  bc: "beco",
  largo: "largo",
  viela: "viela",
  passagem: "passagem",
  ramal: "ramal",
  via: "via",
  servidao: "servidao",
};

const STREET_IGNORED = new Set([
  ...Object.keys(STREET_TYPE_MAP),
  "acesso",
  "a",
  "ao",
  "as",
  "aos",
  "de",
  "da",
  "do",
  "das",
  "dos",
  "conjunto",
  "cj",
  "quadra",
  "qd",
  "lote",
  "lt",
]);

const TITLE_MAP: Record<string, string> = {
  dr: "doutor",
  dra: "doutora",
  prof: "professor",
  profa: "professora",
  eng: "engenheiro",
  cel: "coronel",
  gen: "general",
  mal: "marechal",
  pres: "presidente",
  gov: "governador",
  sen: "senador",
  dep: "deputado",
  pe: "padre",
  alm: "almirante",
  brig: "brigadeiro",
  visc: "visconde",
  cons: "conselheiro",
  des: "desembargador",
  mons: "monsenhor",
  sto: "santo",
  sta: "santa",
};

const DISTRICT_STOP = new Set([
  "de",
  "da",
  "do",
  "das",
  "dos",
  "e",
  "i",
  "ii",
  "iii",
  "iv",
  "v",
  "1",
  "2",
  "3",
  "4",
  "5",
  "etapa",
  "setor",
  "zona",
]);

export function onlyDigits(value: string | null | undefined) {
  return (value ?? "").replace(/\D/g, "");
}

export function formatCep(value: string) {
  const digits = onlyDigits(value).slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

export function distanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

function normalize(value: string | null | undefined) {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Remove complementos de faixa dos Correios (" - de 100 a 200", "(Cj ...)"). */
function cleanStreetText(value: string | null | undefined) {
  return (value ?? "")
    .replace(/\s*\([^)]*\)/g, " ")
    .replace(/\s+-\s+(de|ate|lado)\b.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function streetType(value: string) {
  const first = normalize(cleanStreetText(value)).split(" ")[0] ?? "";
  return STREET_TYPE_MAP[first] ?? "";
}

function streetTokens(value: string) {
  const raw = normalize(cleanStreetText(value)).split(" ").filter(Boolean);
  const out: string[] = [];
  for (const token of raw) {
    if (STREET_IGNORED.has(token)) continue;
    out.push(TITLE_MAP[token] ?? token);
  }
  // Preserva ruas numéricas ("Rua 5", "Avenida 7") quando o número é o próprio nome.
  if (!out.length) {
    return raw.filter((token) => !STREET_TYPE_MAP[token]);
  }
  const nonNumeric = out.filter((token) => !/^\d+$/.test(token));
  return nonNumeric.length ? nonNumeric : out;
}

function editDistance(a: string, b: string) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, index) => index);
  for (let j = 1; j <= n; j++) {
    let prev = dp[0];
    dp[0] = j;
    for (let i = 1; i <= m; i++) {
      const temp = dp[i];
      dp[i] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[i], dp[i - 1]);
      prev = temp;
    }
  }
  return dp[m];
}

function wordsClose(a: string, b: string) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  return editDistance(a, b) <= 1;
}

function streetsMatch(expected: string, candidate: string) {
  const a = streetTokens(expected);
  const b = streetTokens(candidate);
  if (!a.length || !b.length) return false;
  if (a.length === b.length) {
    return a.every((word, idx) => wordsClose(word, b[idx]));
  }
  // Só aceita diferença de palavras em nomes longos (>= 3 palavras, ex. título omitido).
  const smaller = a.length < b.length ? a : b;
  const bigger = a.length < b.length ? b : a;
  if (smaller.length < 2 || bigger.length - smaller.length > 1) return false;
  const matched = smaller.filter((word) => bigger.some((other) => wordsClose(word, other))).length;
  return matched === smaller.length && smaller.length / bigger.length >= 0.75;
}

function districtOverlap(expected: string, candidate: string) {
  const a = normalize(expected)
    .split(" ")
    .filter((token) => token.length > 1 && !DISTRICT_STOP.has(token));
  const b = new Set(
    normalize(candidate)
      .split(" ")
      .filter((token) => token.length > 1 && !DISTRICT_STOP.has(token)),
  );
  if (!a.length || !b.size) return 0;
  let hits = 0;
  for (const token of a) {
    if (b.has(token)) hits++;
  }
  return hits / a.length;
}

function sameState(expectedUfOrName: string, candidateState: string) {
  const exp = normalize(expectedUfOrName);
  const cand = normalize(candidateState);
  if (!exp || !cand) return true;
  const expFull = UF_NAMES[exp.toUpperCase()] ?? exp;
  const candFull = UF_NAMES[cand.toUpperCase()] ?? cand;
  return expFull === candFull || exp === cand;
}

function sameCity(expectedCity: string, candidateCity: string, state: string) {
  const exp = normalize(expectedCity);
  const cand = normalize(candidateCity);
  if (!exp || !cand) return true;
  if (exp === cand) return true;
  // No DF, regiões administrativas (Taguatinga, Guará etc.) aparecem no lugar de Brasília.
  if (normalize(state) === "df" || normalize(state) === "distrito federal") return true;
  return false;
}

function inBrazilBounds(lat: number | null, lng: number | null): lat is number {
  return lat != null && lng != null && lat >= -34.5 && lat <= 6 && lng >= -75 && lng <= -30;
}

function finiteOrNull(value: unknown) {
  const num = typeof value === "string" ? Number(value) : value;
  return typeof num === "number" && Number.isFinite(num) ? num : null;
}

async function fetchJson(url: string, timeoutMs = 6000) {
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "PDEF-Soft/1.0 (gerproj.vercel.app)" },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!response.ok) return null;
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

async function fetchCepAnchor(raw: string): Promise<CepAnchor | null> {
  const cep = onlyDigits(raw);
  if (cep.length !== 8) return null;

  const [viaCepRaw, awesomeRaw] = await Promise.all([
    fetchJson(`https://viacep.com.br/ws/${cep}/json/`, 5000),
    fetchJson(`https://cep.awesomeapi.com.br/json/${cep}`, 5000),
  ]);

  const viaCep =
    viaCepRaw && typeof viaCepRaw === "object" && !(viaCepRaw as { erro?: unknown }).erro
      ? (viaCepRaw as { logradouro?: string; bairro?: string; localidade?: string; uf?: string })
      : null;

  const awesome =
    awesomeRaw && typeof awesomeRaw === "object" && !(awesomeRaw as { status?: number }).status
      ? (awesomeRaw as {
          address_name?: string;
          address?: string;
          district?: string;
          city?: string;
          state?: string;
          lat?: string;
          lng?: string;
        })
      : null;

  let city = viaCep?.localidade ?? awesome?.city ?? "";
  let state = (viaCep?.uf ?? awesome?.state ?? "").toUpperCase();
  let street = cleanStreetText(viaCep?.logradouro || awesome?.address_name || awesome?.address || "");
  let district = (viaCep?.bairro ?? awesome?.district ?? "").trim();
  let latitude = finiteOrNull(awesome?.lat);
  let longitude = finiteOrNull(awesome?.lng);

  if (latitude != null && awesome?.city && city && normalize(awesome.city) !== normalize(city)) {
    latitude = null;
    longitude = null;
  }

  if (!city) {
    const brasil = (await fetchJson(`https://brasilapi.com.br/api/cep/v2/${cep}`, 5000)) as {
      street?: string;
      neighborhood?: string;
      city?: string;
      state?: string;
      service?: string;
      location?: { coordinates?: { latitude?: string; longitude?: string } };
    } | null;
    if (!brasil?.city) return null;
    city = brasil.city;
    state = (brasil.state ?? "").toUpperCase();
    street = cleanStreetText(brasil.street ?? "");
    district = (brasil.neighborhood ?? "").trim();
    // BrasilAPI com open-cep costuma devolver só o centro da cidade; só usa coordenada sem rua ou outro serviço.
    if (brasil.service !== "open-cep" || !street) {
      latitude = finiteOrNull(brasil.location?.coordinates?.latitude);
      longitude = finiteOrNull(brasil.location?.coordinates?.longitude);
    }
  }

  if (!inBrazilBounds(latitude, longitude)) {
    latitude = null;
    longitude = null;
  }

  return {
    cep: formatCep(cep),
    street,
    district,
    city,
    state,
    latitude,
    longitude,
    streetLevel: Boolean(street),
  };
}

/** Quando o usuário não preencheu o CEP, descobre o CEP pela combinação UF + Cidade + Rua (+ Bairro). */
async function inferCepFromStreet(input: {
  street: string;
  district: string;
  city: string;
  state: string;
}): Promise<{ matched: CepAnchor | null; homonyms: { cep: string; district: string; street: string }[] }> {
  const state = input.state.trim().toUpperCase();
  const city = input.city.trim();
  const cleanStreet = cleanStreetText(input.street);
  if (state.length !== 2 || city.length < 2 || cleanStreet.length < 3) {
    return { matched: null, homonyms: [] };
  }

  const url = `https://viacep.com.br/ws/${encodeURIComponent(state)}/${encodeURIComponent(city)}/${encodeURIComponent(cleanStreet)}/json/`;
  const rows = (await fetchJson(url, 5000)) as
    | { cep?: string; logradouro?: string; bairro?: string; localidade?: string; uf?: string }[]
    | null;
  if (!Array.isArray(rows) || !rows.length) {
    return { matched: null, homonyms: [] };
  }

  const sameStreetRows = rows.filter((row) => row.cep && streetsMatch(cleanStreet, row.logradouro ?? ""));
  if (!sameStreetRows.length) return { matched: null, homonyms: [] };

  // Agrupa por bairro/setor (5 primeiros dígitos do CEP) para identificar ruas homônimas.
  const bySector = new Map<string, { cep: string; district: string; street: string }>();
  for (const row of sameStreetRows) {
    const digits = onlyDigits(row.cep);
    if (digits.length !== 8) continue;
    const key = `${digits.slice(0, 5)}:${normalize(row.bairro)}`;
    if (!bySector.has(key)) {
      bySector.set(key, {
        cep: formatCep(digits),
        district: (row.bairro ?? "").trim(),
        street: cleanStreetText(row.logradouro ?? cleanStreet),
      });
    }
  }
  const homonyms = [...bySector.values()];

  if (input.district.trim()) {
    const best = homonyms
      .map((item) => ({ item, overlap: districtOverlap(input.district, item.district) }))
      .filter((entry) => entry.overlap >= 0.5)
      .sort((a, b) => b.overlap - a.overlap)[0]?.item;
    if (best) {
      return { matched: await fetchCepAnchor(best.cep), homonyms };
    }
    return { matched: null, homonyms };
  }

  if (homonyms.length === 1) {
    return { matched: await fetchCepAnchor(homonyms[0].cep), homonyms };
  }
  return { matched: null, homonyms };
}

async function queryEsri(
  singleLine: string,
  bias: { latitude: number; longitude: number } | null,
): Promise<Candidate[]> {
  if (!singleLine.trim()) return [];
  const params = new URLSearchParams({
    f: "json",
    SingleLine: singleLine,
    CountryCode: "BRA",
    maxLocations: "10",
    outFields: "Match_addr,Addr_type,PlaceName,StName,AddNum,Nbrhd,District,City,Region,RegionAbbr,Postal,Score",
  });
  if (bias) {
    params.set("location", `${bias.longitude},${bias.latitude}`);
  }
  const data = (await fetchJson(
    `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?${params}`,
    7000,
  )) as {
    candidates?: {
      address?: string;
      score?: number;
      location?: { x?: number; y?: number };
      attributes?: {
        Addr_type?: string;
        StName?: string;
        AddNum?: string | number;
        Nbrhd?: string;
        District?: string;
        City?: string;
        Region?: string;
        RegionAbbr?: string;
        Postal?: string;
        Score?: number;
      };
    }[];
  } | null;

  const out: Candidate[] = [];
  for (const item of data?.candidates ?? []) {
    const latitude = finiteOrNull(item.location?.y);
    const longitude = finiteOrNull(item.location?.x);
    if (!inBrazilBounds(latitude, longitude) || longitude == null) continue;
    const attrs = item.attributes ?? {};
    const rawType = attrs.Addr_type ?? "";
    const addrType: Candidate["addrType"] =
      rawType === "PointAddress" || rawType === "Subaddress"
        ? "PointAddress"
        : rawType === "StreetAddress" || rawType === "StreetInt"
          ? "StreetAddress"
          : rawType === "StreetName"
            ? "StreetName"
            : "Locality";
    const firstSegment = (item.address ?? "").split(",")[0] ?? "";
    out.push({
      source: "esri",
      latitude,
      longitude,
      addrType,
      street: firstSegment || attrs.StName || "",
      houseNumber: onlyDigits(String(attrs.AddNum ?? "")),
      district: (attrs.Nbrhd || attrs.District || "").trim(),
      city: (attrs.City ?? "").trim(),
      state: (attrs.RegionAbbr || attrs.Region || "").trim(),
      postal: onlyDigits(attrs.Postal),
      rawScore: finiteOrNull(attrs.Score ?? item.score) ?? 0,
      label: item.address ?? "",
    });
  }
  return out;
}

async function queryNominatim(queryText: string): Promise<Candidate[]> {
  if (!queryText.trim()) return [];
  const params = new URLSearchParams({
    format: "jsonv2",
    limit: "10",
    addressdetails: "1",
    countrycodes: "br",
    q: queryText,
  });
  const data = (await fetchJson(`https://nominatim.openstreetmap.org/search?${params}`, 7000)) as
    | {
        lat?: string;
        lon?: string;
        display_name?: string;
        address?: {
          road?: string;
          pedestrian?: string;
          house_number?: string;
          suburb?: string;
          neighbourhood?: string;
          quarter?: string;
          residential?: string;
          city?: string;
          town?: string;
          village?: string;
          municipality?: string;
          state?: string;
          postcode?: string;
          "ISO3166-2-lvl4"?: string;
        };
      }[]
    | null;

  if (!Array.isArray(data)) return [];
  const out: Candidate[] = [];
  for (const item of data) {
    const latitude = finiteOrNull(item.lat);
    const longitude = finiteOrNull(item.lon);
    if (!inBrazilBounds(latitude, longitude) || longitude == null) continue;
    const addr = item.address ?? {};
    const road = addr.road || addr.pedestrian || "";
    const houseNumber = onlyDigits(addr.house_number);
    out.push({
      source: "osm",
      latitude,
      longitude,
      addrType: houseNumber ? "PointAddress" : road ? "StreetName" : "Locality",
      street: road,
      houseNumber,
      district: (addr.suburb || addr.neighbourhood || addr.quarter || addr.residential || "").trim(),
      city: (addr.city || addr.town || addr.village || addr.municipality || "").trim(),
      state: ((addr["ISO3166-2-lvl4"] ?? "").replace(/^BR-/i, "") || addr.state || "").trim(),
      postal: onlyDigits(addr.postcode),
      rawScore: 85,
      label: item.display_name ?? "",
    });
  }
  return out;
}

function cepConsistentWithAddress(
  cepInfo: CepAnchor,
  address: { street: string; district: string; city: string; state: string },
) {
  if (address.state && !sameState(address.state, cepInfo.state)) return false;
  if (address.city && !sameCity(address.city, cepInfo.city, cepInfo.state)) return false;
  if (!cepInfo.street) return true;
  if (!address.street) return true;
  if (streetsMatch(address.street, cepInfo.street)) return true;
  // Rua editada para outra, mas no mesmo bairro: não usa âncora de rua errada.
  return false;
}

export async function lookupCep(raw: string): Promise<CepResult | null> {
  const info = await fetchCepAnchor(raw);
  if (!info) return null;
  const located = await geocodeWithAlternatives({
    cep: info.cep,
    street: info.street,
    number: "",
    district: info.district,
    city: info.city,
    state: info.state,
  });
  return {
    cep: info.cep,
    street: info.street,
    district: info.district,
    city: info.city,
    state: info.state,
    latitude: located?.latitude ?? info.latitude,
    longitude: located?.longitude ?? info.longitude,
  };
}

/**
 * Converte endereço em coordenadas cruzando CEP, rua, número, bairro, cidade e UF
 * em múltiplas fontes para não confundir ruas de mesmo nome em bairros diferentes.
 */
export async function geocodeWithAlternatives(
  address: Pick<ClientAddress, "cep" | "street" | "number" | "district" | "city" | "state">,
): Promise<GeocodeResult | null> {
  const rawCep = onlyDigits(address.cep);
  const directCep = rawCep.length === 8 ? await fetchCepAnchor(rawCep) : null;

  const explicitStreet = cleanStreetText(address.street);
  const explicitDistrict = address.district.trim();
  const explicitCity = address.city.trim();
  const explicitState = address.state.trim().toUpperCase();
  const houseNumber = onlyDigits(address.number);

  const usableDirectCep =
    directCep &&
    cepConsistentWithAddress(directCep, {
      street: explicitStreet,
      district: explicitDistrict,
      city: explicitCity,
      state: explicitState,
    })
      ? directCep
      : null;

  const inferred =
    !usableDirectCep && explicitStreet && explicitCity && explicitState
      ? await inferCepFromStreet({
          street: explicitStreet,
          district: explicitDistrict,
          city: explicitCity,
          state: explicitState,
        })
      : { matched: null, homonyms: [] };

  const cepInfo = usableDirectCep ?? inferred.matched;
  const street = explicitStreet || cepInfo?.street || "";
  const district = explicitDistrict || cepInfo?.district || "";
  const city = explicitCity || cepInfo?.city || "";
  const state = explicitState || cepInfo?.state || "";
  const effectiveCep = cepInfo ? onlyDigits(cepInfo.cep) : "";
  const cepSector = effectiveCep.slice(0, 5);

  if (!city && !effectiveCep) return null;

  const anchor =
    cepInfo?.latitude != null && cepInfo.longitude != null
      ? { latitude: cepInfo.latitude, longitude: cepInfo.longitude, streetLevel: cepInfo.streetLevel }
      : null;

  const streetWithNumber = [street, houseNumber].filter(Boolean).join(" ");
  const lineWithCep = [streetWithNumber, district, city, state, effectiveCep ? formatCep(effectiveCep) : ""]
    .filter(Boolean)
    .join(", ");
  const lineWithoutCep = [streetWithNumber, district, city, state].filter(Boolean).join(", ");
  const osmLine = [streetWithNumber, district, city, state, "Brasil"].filter(Boolean).join(", ");

  const [esriWithCep, esriWithoutCep, osmCandidates] = await Promise.all([
    effectiveCep && street ? queryEsri(lineWithCep, anchor) : Promise.resolve([]),
    lineWithoutCep ? queryEsri(lineWithoutCep, anchor) : Promise.resolve([]),
    osmLine ? queryNominatim(osmLine) : Promise.resolve([]),
  ]);

  const expectedType = street ? streetType(street) : "";
  const scored: { candidate: Candidate; score: number }[] = [];

  for (const candidate of [...esriWithCep, ...esriWithoutCep, ...osmCandidates]) {
    if (state && candidate.state && !sameState(state, candidate.state)) continue;
    if (city && candidate.city && !sameCity(city, candidate.city, state)) continue;

    if (street) {
      if (candidate.addrType === "Locality") continue;
      if (!streetsMatch(street, candidate.street)) continue;
    }

    let score = candidate.rawScore * 0.2;

    if (candidate.addrType === "PointAddress") score += houseNumber ? 42 : 25;
    else if (candidate.addrType === "StreetAddress") score += houseNumber ? 30 : 22;
    else if (candidate.addrType === "StreetName") score += houseNumber ? 16 : 26;
    else score += 10;

    if (houseNumber && candidate.houseNumber === houseNumber) {
      score += 22;
    }

    const candType = streetType(candidate.street);
    if (expectedType && candType) {
      score += expectedType === candType ? 10 : -8;
    }
    if (/^acesso\b/i.test(normalize(candidate.street)) && !/^acesso\b/i.test(normalize(street))) {
      score -= 25;
    }

    // CEP: os 5 primeiros dígitos identificam o setor/bairro e separam ruas homônimas.
    const candPostal = candidate.postal;
    const isCityPlaceholderCep = candPostal.length === 8 && candPostal.endsWith("00000");
    if (cepSector.length === 5 && candPostal.length >= 5 && !isCityPlaceholderCep) {
      const candSector = candPostal.slice(0, 5);
      if (candPostal.length === 8 && candPostal === effectiveCep) score += 50;
      else if (candSector === cepSector) score += 45;
      else if (candSector.endsWith("99")) score -= 35;
      else score -= 85;
    } else if (candPostal.length >= 5 && !isCityPlaceholderCep && !candPostal.slice(0, 5).endsWith("99")) {
      score += 10;
    }

    if (district && candidate.district && normalize(candidate.district) !== normalize(city)) {
      const overlap = districtOverlap(district, candidate.district);
      if (overlap >= 0.5) score += 28;
      else score -= 75;
    }

    if (anchor) {
      const dist = distanceMeters(anchor, candidate);
      if (anchor.streetLevel) {
        if (dist <= 800) score += 22;
        else if (dist <= 2000) score += 14;
        else if (dist <= 4500) score += 5;
        else if (dist <= 8000) score -= 20;
        else score -= 60;
      } else if (dist > 25_000) {
        score -= 50;
      }
    }

    scored.push({ candidate, score });
  }

  scored.sort((a, b) => b.score - a.score);

  let winner: { latitude: number; longitude: number } | null =
    scored.length && scored[0].score > 20
      ? { latitude: scored[0].candidate.latitude, longitude: scored[0].candidate.longitude }
      : anchor
        ? { latitude: anchor.latitude, longitude: anchor.longitude }
        : null;

  // Último recurso: centro do CEP ou bairro na mesma cidade.
  if (!winner && (effectiveCep || district) && city) {
    const fallbackQuery = [district, city, state, effectiveCep ? formatCep(effectiveCep) : ""]
      .filter(Boolean)
      .join(", ");
    const fallback = (await queryEsri(fallbackQuery, null)).find(
      (item) => (!state || sameState(state, item.state)) && (!city || sameCity(city, item.city, state)),
    );
    if (fallback) {
      winner = { latitude: fallback.latitude, longitude: fallback.longitude };
    }
  }

  if (!winner) return null;

  // Se o usuário não informou CEP nem bairro e existem ruas homônimas em bairros distintos, devolve opções.
  const alternatives: GeocodeAlternative[] = [];
  if (!effectiveCep && !explicitDistrict && inferred.homonyms.length > 1) {
    const anchors = await Promise.all(
      inferred.homonyms.slice(0, 5).map(async (item) => ({
        item,
        info: await fetchCepAnchor(item.cep),
      })),
    );
    for (const { item, info } of anchors) {
      if (info?.latitude == null || info.longitude == null) continue;
      alternatives.push({
        label: item.district ? `${item.district} (${item.cep})` : item.cep,
        district: item.district,
        cep: item.cep,
        latitude: info.latitude,
        longitude: info.longitude,
      });
    }
  }

  return { ...winner, alternatives };
}

export async function geocodeAddress(
  address: Pick<ClientAddress, "cep" | "street" | "number" | "district" | "city" | "state">,
) {
  const hit = await geocodeWithAlternatives(address);
  return hit ? { latitude: hit.latitude, longitude: hit.longitude } : null;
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
    patch.radiusMeters =
      radius == null ? DEFAULT_RADIUS_METERS : Math.round(Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, radius)));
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
