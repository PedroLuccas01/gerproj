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

async function readCashUnlockTokens() {
  const headerStore = await headers();
  const fromHeader = headerStore.get(CASH_UNLOCK_HEADER)?.trim();
  const jar = await cookies();
  const fromCookie = jar.get(CASH_UNLOCK_COOKIE)?.value;
  return [fromHeader, fromCookie].filter((value): value is string => Boolean(value));
}

export async function isCashUnlocked(userId: string) {
  const tokens = await readCashUnlockTokens();
  for (const token of tokens) {
    try {
      const { payload } = await jwtVerify(token, secret());
      if (payload.sub === userId && payload.scope === "cash") return true;
    } catch {
      /* tenta o proximo */
    }
  }
  return false;
}

export function cashLocked() {
  const error = new Error("CASH_LOCKED");
  throw error;
}

export async function requireCashUnlock(userId: string) {
  if (!(await isCashUnlocked(userId))) cashLocked();
}
