import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import { toAuthUser } from "@/lib/access";
import { SESSION_COOKIE, type AuthUser, type SessionUser } from "@/lib/auth-types";

const COOKIE = SESSION_COOKIE;

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET não configurado");
  return new TextEncoder().encode(value);
}

const WEB_SESSION_TTL = "12h";
/** App mobile fica logado por mais tempo (token guardado no SecureStore). */
export const MOBILE_SESSION_TTL = "30d";

export function isMobileClient(request: Request) {
  return request.headers.get("x-client")?.toLowerCase() === "mobile";
}

export async function createSessionToken(user: SessionUser, ttl: string = WEB_SESSION_TTL) {
  return new SignJWT({ email: user.email, name: user.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(ttl)
    .sign(secret());
}

export async function createSession(user: SessionUser, ttl: string = WEB_SESSION_TTL) {
  const token = await createSessionToken(user, ttl);

  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });

  return token;
}

export async function clearSession() {
  const jar = await cookies();
  jar.set(COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

async function readBearerToken() {
  const headerStore = await headers();
  const authorization = headerStore.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  const token = authorization.slice("Bearer ".length).trim();
  return token || null;
}

async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    if (!payload.sub || typeof payload.email !== "string" || typeof payload.name !== "string") {
      return null;
    }
    return { id: payload.sub, email: payload.email, name: payload.name };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const bearer = await readBearerToken();
  const cookie = jar.get(COOKIE)?.value ?? null;

  // O app envia Bearer: ele vence um cookie antigo/vencido (evita "Nao autenticado" indevido).
  const candidates = [bearer, cookie].filter((value): value is string => Boolean(value));
  for (const token of candidates) {
    const user = await verifySessionToken(token);
    if (user) return user;
  }
  return null;
}

export async function requireUser() {
  const user = await getSessionUser();
  if (!user) {
    const error = new Error("UNAUTHENTICATED");
    throw error;
  }
  return user;
}

export async function requireAccess(): Promise<AuthUser> {
  const user = await toAuthUser(await requireUser());
  if (user.status !== "active") {
    const error = new Error("FORBIDDEN");
    throw error;
  }
  return user;
}
