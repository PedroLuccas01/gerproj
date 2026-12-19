import * as SecureStore from "expo-secure-store";
import { API_URL } from "../config";

const TOKEN_KEY = "pdef_session_token";
const CASH_UNLOCK_KEY = "pdef_cash_unlock_token";
const COOKIE_NAME = "pdef_session";
const CASH_COOKIE_NAME = "pdef_cash_unlock";

export async function getToken() {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setToken(token: string | null) {
  if (!token) {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function getCashUnlockToken() {
  return SecureStore.getItemAsync(CASH_UNLOCK_KEY);
}

export async function setCashUnlockToken(token: string | null) {
  if (!token) {
    await SecureStore.deleteItemAsync(CASH_UNLOCK_KEY);
    return;
  }
  await SecureStore.setItemAsync(CASH_UNLOCK_KEY, token);
}

export function extractSessionToken(payload: { token?: unknown }, headers: Headers) {
  if (typeof payload.token === "string" && payload.token.trim()) {
    return payload.token.trim();
  }

  const raw =
    headers.get("set-cookie") ||
    headers.get("Set-Cookie") ||
    // algumas stacks Expo/Android expoem assim
    (headers as unknown as { map?: Record<string, string> }).map?.["set-cookie"] ||
    "";

  if (!raw) return null;
  const match = String(raw).match(new RegExp(`${COOKIE_NAME}=([^;]+)`));
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let unauthorizedHandler: (() => void) | null = null;

/** Chamado quando a API responde 401 com um token enviado (sessao vencida/invalida). */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  token?: string | null;
  auth?: boolean;
};

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const useAuth = options.auth !== false;
  const token = options.token === undefined ? (useAuth ? await getToken() : null) : options.token;
  const cashUnlock = useAuth ? await getCashUnlockToken() : null;
  const cookieParts: string[] = [];
  if (token) {
    headers.Authorization = `Bearer ${token}`;
    cookieParts.push(`${COOKIE_NAME}=${token}`);
  }
  if (cashUnlock) {
    headers["x-cash-unlock"] = cashUnlock;
    cookieParts.push(`${CASH_COOKIE_NAME}=${cashUnlock}`);
  }
  if (cookieParts.length) {
    headers.Cookie = cookieParts.join("; ");
  }

  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? (options.body !== undefined ? "POST" : "GET"),
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    // Sessao vai so no Bearer; nao deixar o cookie jar nativo mandar cookie antigo.
    credentials: "omit",
  });

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!response.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof (data as { error: unknown }).error === "string"
        ? (data as { error: string }).error
        : "Nao foi possivel concluir a solicitacao.";
    const code =
      data && typeof data === "object" && "code" in data && typeof (data as { code: unknown }).code === "string"
        ? (data as { code: string }).code
        : undefined;
    if (response.status === 401 && useAuth && token && !path.startsWith("/api/auth/")) {
      unauthorizedHandler?.();
    }
    throw new ApiError(message, response.status, code);
  }

  return data as T;
}

export async function apiDownload(path: string) {
  const headers: Record<string, string> = { Accept: "*/*" };
  const token = await getToken();
  const cashUnlock = await getCashUnlockToken();
  const cookieParts: string[] = [];
  if (token) {
    headers.Authorization = `Bearer ${token}`;
    cookieParts.push(`${COOKIE_NAME}=${token}`);
  }
  if (cashUnlock) {
    headers["x-cash-unlock"] = cashUnlock;
    cookieParts.push(`${CASH_COOKIE_NAME}=${cashUnlock}`);
  }
  if (cookieParts.length) headers.Cookie = cookieParts.join("; ");

  const response = await fetch(`${API_URL}${path}`, { headers, credentials: "omit" });
  if (!response.ok) {
    let message = "Nao foi possivel exportar.";
    try {
      const data = (await response.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      /* resposta sem JSON */
    }
    if (response.status === 401 && token) unauthorizedHandler?.();
    throw new ApiError(message, response.status);
  }
  const disposition = response.headers.get("content-disposition") ?? "";
  const filename = disposition.match(/filename="([^"]+)"/)?.[1] ?? "arquivo";
  return { bytes: new Uint8Array(await response.arrayBuffer()), filename };
}

async function authFormRequest(
  path: "/api/auth/login" | "/api/auth/signup",
  body: Record<string, string>,
) {
  const response = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "x-client": "mobile",
    },
    body: JSON.stringify(body),
    credentials: "omit",
  });

  const text = await response.text();
  let data: { user?: unknown; token?: string; error?: string } = {};
  if (text) {
    try {
      data = JSON.parse(text) as typeof data;
    } catch {
      data = { error: text };
    }
  }

  if (!response.ok) {
    throw new ApiError(data.error || "Nao foi possivel autenticar.", response.status);
  }

  const token = extractSessionToken(data, response.headers);
  return { user: data.user, token };
}

export async function loginRequest(email: string, password: string) {
  return authFormRequest("/api/auth/login", {
    email: email.trim().toLowerCase(),
    password,
  });
}

export async function signupRequest(name: string, email: string, password: string) {
  return authFormRequest("/api/auth/signup", {
    name: name.trim(),
    email: email.trim().toLowerCase(),
    password,
  });
}

export type UploadedAttachment = {
  url: string;
  pathname: string;
  fileName: string;
  mimeType: string;
  size: number;
};

export async function uploadProjectFile(
  projectId: string,
  file: { uri: string; name: string; type: string },
) {
  const token = await getToken();
  const form = new FormData();
  form.append("file", {
    uri: file.uri,
    name: file.name,
    type: file.type,
  } as unknown as Blob);

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
    headers.Cookie = `${COOKIE_NAME}=${token}`;
  }

  const response = await fetch(`${API_URL}/api/projects/${projectId}/history/upload`, {
    method: "POST",
    headers,
    body: form,
    credentials: "omit",
  });

  const text = await response.text();
  let data: UploadedAttachment & { error?: string } = {
    url: "",
    pathname: "",
    fileName: "",
    mimeType: "",
    size: 0,
  };
  if (text) {
    try {
      data = JSON.parse(text) as typeof data;
    } catch {
      data = { ...data, error: text };
    }
  }

  if (!response.ok) {
    throw new ApiError(data.error || "Falha no upload do anexo.", response.status);
  }
  return data;
}
