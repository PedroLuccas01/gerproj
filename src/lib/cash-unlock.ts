import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";

export const CASH_UNLOCK_COOKIE = "pdef_cash_unlock";
export const CASH_UNLOCK_HEADER = "x-cash-unlock";
const UNLOCK_TTL = "4h";

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET não configurado");
  return new TextEncoder().encode(value);
}

export async function createCashUnlockToken(userId: string) {
  return new SignJWT({ scope: "cash" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(UNLOCK_TTL)
    .sign(secret());
}

export async function setCashUnlock(userId: string) {
  const token = await createCashUnlockToken(userId);

  const jar = await cookies();
  jar.set(CASH_UNLOCK_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });

  return token;
}

export async function clearCashUnlock() {
  const jar = await cookies();
  jar.set(CASH_UNLOCK_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

async function readCashUnlockToken() {
  const jar = await cookies();
  const fromCookie = jar.get(CASH_UNLOCK_COOKIE)?.value;
  if (fromCookie) return fromCookie;

  const headerStore = await headers();
  const fromHeader = headerStore.get(CASH_UNLOCK_HEADER)?.trim();
  return fromHeader || null;
}

export async function isCashUnlocked(userId: string) {
  const token = await readCashUnlockToken();
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload.sub === userId && payload.scope === "cash";
  } catch {
    return false;
  }
}

export function cashLocked() {
  const error = new Error("CASH_LOCKED");
  throw error;
}

export async function requireCashUnlock(userId: string) {
  if (!(await isCashUnlocked(userId))) cashLocked();
}
