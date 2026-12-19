"use client";

import {
  Building2,
  ClipboardList,
  FolderKanban,
  History,
  KeyRound,
  CircleDollarSign,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  TrendingDown,
  Users,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { canAccessCash } from "@/lib/cash-access-shared";
import { useAuth } from "@/lib/auth";
import { initials } from "@/lib/format";
import { BrandMark } from "./BrandMark";
import { ChangePasswordModal } from "./ChangePasswordModal";
import { NotificationBell } from "./NotificationBell";
import { ThemeToggle } from "./ThemeToggle";
import { cn } from "./ui";
import { APP_BUILD_VERSION } from "@/lib/build-version";

const NAV = [
  { href: "/", label: "Entregas", icon: LayoutDashboard },
  { href: "/atividades", label: "Minhas Atividades", icon: ClipboardList },
  { href: "/projetos", label: "Projetos", icon: FolderKanban },
  { href: "/burndown", label: "Burndown", icon: TrendingDown, managementOnly: true },
  { href: "/colaboradores", label: "Colaboradores", icon: Users, managementOnly: true },
  { href: "/clientes", label: "Clientes", icon: Building2, managementOnly: true },
  { href: "/custos", label: "Custos", icon: CircleDollarSign, adminOnly: true },
  { href: "/caixa", label: "Caixa", icon: Wallet, adminOnly: true },
  { href: "/historico", label: "Histórico", icon: History, managementOnly: true },
  { href: "/configuracoes", label: "Configuração", icon: Settings, adminOnly: true },
];

const SIDEBAR_KEY = "pdef-sidebar-collapsed";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  const visibleNav = NAV.filter((item) => {
    if ("adminOnly" in item && item.adminOnly && !canAccessCash(user)) return false;
    if ("managementOnly" in item && item.managementOnly && !user?.isManagement) return false;
    return true;
  });

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(SIDEBAR_KEY) === "1");
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    setMobileNavOpen(false);
    setProfileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileNavOpen]);

  useEffect(() => {
    if (!profileOpen) return;
    function onPointer(event: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [profileOpen]);

  function toggle() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  const sidebarExpanded = !collapsed || mobileNavOpen;

  return (
    <div className="flex min-h-[100dvh] bg-page">
      {mobileNavOpen ? (
        <button
          type="button"
          aria-label="Fechar menu"
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      ) : null}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex h-[100dvh] shrink-0 flex-col border-r border-line bg-surface pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:translate-x-0 lg:pt-0 lg:pb-0",
          sidebarExpanded ? "w-60" : "w-[72px]",
          mobileNavOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div
          className={cn(
            "flex border-b border-line-subtle",
            sidebarExpanded ? "items-center gap-1 px-3 py-3" : "justify-center px-2 py-3",
          )}
        >
          {sidebarExpanded ? (
            <Link
              href="/"
              className="min-w-0 flex-1 px-3 py-0.5"
              title="CAPSULA"
              onClick={() => setMobileNavOpen(false)}
            >
              <BrandMark />
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => {
              if (mobileNavOpen) setMobileNavOpen(false);
              else toggle();
            }}
            className="shrink-0 rounded-lg p-2 text-muted hover:bg-hover hover:text-ink lg:p-1.5"
            title={sidebarExpanded ? "Retrair menu" : "Expandir menu"}
            aria-label={sidebarExpanded ? "Retrair menu" : "Expandir menu"}
            aria-expanded={sidebarExpanded}
          >
            {mobileNavOpen ? (
              <X className="h-4 w-4 lg:hidden" />
            ) : sidebarExpanded ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </button>
        </div>
        <nav className={cn("flex-1 space-y-1 overflow-y-auto py-3", sidebarExpanded ? "px-3" : "px-2")}>
          {visibleNav.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                onClick={() => setMobileNavOpen(false)}
                className={cn(
                  "flex items-center rounded-lg text-sm font-medium transition",
                  sidebarExpanded ? "gap-3 px-3 py-2.5" : "justify-center px-0 py-2.5",
                  active
                    ? "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                    : "text-muted hover:bg-hover hover:text-ink",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {sidebarExpanded ? item.label : null}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-line-subtle bg-surface px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:gap-3 sm:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="shrink-0 rounded-lg p-2 text-muted hover:bg-hover hover:text-ink lg:hidden"
              aria-label="Abrir menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="min-w-0 truncate text-xs font-light tracking-wide text-muted sm:text-sm">
              <span className="hidden sm:inline">Gestão de Projetos - PDef | </span>
              {APP_BUILD_VERSION}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <ThemeToggle compact className="sm:hidden" />
            <ThemeToggle className="hidden w-[168px] sm:grid" />
            <NotificationBell />
            {user ? (
              <div ref={profileRef} className="relative">
                <button
                  type="button"
                  onClick={() => setProfileOpen((prev) => !prev)}
                  className="flex min-w-0 items-center gap-2 rounded-lg p-1 hover:bg-hover"
                  title="Perfil"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                    {initials(user.name)}
                  </span>
                  <span className="hidden max-w-[180px] truncate text-sm font-medium text-ink sm:inline">
                    {user.name}
                  </span>
                </button>
                {profileOpen ? (
                  <div className="absolute right-0 top-full z-40 mt-1 min-w-[180px] rounded-lg border border-line bg-surface py-1 shadow-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        setPasswordOpen(true);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-ink hover:bg-hover"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-muted" />
                      Alterar senha
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
            <button
              type="button"
              title="Sair"
              onClick={async () => {
                await logout();
                window.location.assign("/login");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg p-2 text-xs text-muted hover:bg-hover hover:text-ink sm:px-2 sm:py-1.5"
            >
              <LogOut className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </header>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
      </div>
      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  );
}
