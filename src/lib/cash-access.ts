import { requireAdmin } from "@/lib/access";
import { requireAccess } from "@/lib/session";

export async function requireCashAdmin() {
  const access = await requireAccess();
  requireAdmin(access);
  return access;
}
