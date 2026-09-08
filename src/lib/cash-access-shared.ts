import type { AuthUser } from "@/lib/auth-types";

export function canAccessCash(user: Pick<AuthUser, "isAdmin"> | null | undefined) {
  return Boolean(user?.isAdmin);
}
