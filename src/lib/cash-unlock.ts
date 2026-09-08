import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

export const CASH_UNLOCK_COOKIE = "pdef_cash_unlock";
const UNLOCK_TTL = "4h";

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET não configurado");
  return new TextEncoder().encode(value);
}

export async function setCashUnlock(userId: string) {
  const token = await new SignJWT({ scope: "cash" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(UNLOCK_TTL)
    .sign(secret());

  const jar = await cookies();
  jar.set(CASH_UNLOCK_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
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

export async function isCashUnlocked(userId: string) {
  const jar = await cookies();
  const token = jar.get(CASH_UNLOCK_COOKIE)?.value;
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
