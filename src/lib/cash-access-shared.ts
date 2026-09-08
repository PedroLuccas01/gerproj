import type { AuthUser } from "@/lib/auth-types";
import { isSupportLogin } from "@/lib/support-ident";

export function canAccessCash(user: Pick<AuthUser, "isAdmin" | "email"> | null | undefined) {
  if (!user) return false;
  return user.isAdmin || isSupportLogin(user.email);
}
