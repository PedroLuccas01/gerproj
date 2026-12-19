import type { AuthUser } from "../auth/types";
import { t } from "../i18n";

export type NavItem = {
  href: string;
  label: string;
  icon: keyof typeof NAV_ICONS;
  managementOnly?: boolean;
  adminOnly?: boolean;
};

export const NAV_ICONS = {
  entregas: "grid-outline",
  atividades: "clipboard-outline",
  projetos: "folder-outline",
  notificacoes: "notifications-outline",
  burndown: "trending-down-outline",
  carga: "bar-chart-outline",
  colaboradores: "people-outline",
  clientes: "business-outline",
  custos: "cash-outline",
  caixa: "wallet-outline",
  historico: "time-outline",
  configuracoes: "settings-outline",
} as const;

export const NAV: NavItem[] = [
  { href: "/", label: t.entregas, icon: "entregas" },
  { href: "/atividades", label: t.minhasAtividades, icon: "atividades" },
  { href: "/projetos", label: "Projetos", icon: "projetos" },
  { href: "/burndown", label: "Burndown", icon: "burndown", managementOnly: true },
  { href: "/carga", label: "Carga", icon: "carga", managementOnly: true },
  { href: "/colaboradores", label: "Colaboradores", icon: "colaboradores", managementOnly: true },
  { href: "/clientes", label: "Clientes", icon: "clientes", managementOnly: true },
  { href: "/custos", label: "Custos", icon: "custos", adminOnly: true },
  { href: "/caixa", label: "Caixa", icon: "caixa", adminOnly: true },
  { href: "/historico", label: t.historico, icon: "historico", managementOnly: true },
  { href: "/configuracoes", label: "Configuração", icon: "configuracoes", adminOnly: true },
];

export function visibleNav(user: AuthUser | null) {
  return NAV.filter((item) => {
    if (item.adminOnly && !user?.isAdmin) return false;
    if (item.managementOnly && !user?.isManagement) return false;
    return true;
  });
}
