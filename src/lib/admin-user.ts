import type { Area } from "@/lib/types";

export const ADMIN_ROLE = "Administrador";
export const ADMIN_AREA: Area = "gestao";

export function adminCollaboratorProfile() {
  return { role: ADMIN_ROLE, area: ADMIN_AREA };
}
