import { forbid } from "@/lib/access";
import { canAccessCash } from "@/lib/cash-access-shared";
import { requireCashUnlock } from "@/lib/cash-unlock";
import { requireAccess } from "@/lib/session";

export { canAccessCash } from "@/lib/cash-access-shared";

export async function requireCashAdmin() {
  const access = await requireAccess();
  if (!canAccessCash(access)) forbid("Apenas o administrador pode realizar esta ação.");
  await requireCashUnlock(access.id);
  return access;
}
