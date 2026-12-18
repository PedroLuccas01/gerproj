"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui";

export function ProjectSubnav({
  projectId,
  isManagement,
}: {
  projectId: string;
  isManagement: boolean;
}) {
  const pathname = usePathname();
  const tabs = [
    ...(isManagement
      ? [{ href: `/projetos/${projectId}`, label: "Detalhes", match: (path: string) => path === `/projetos/${projectId}` }]
      : []),
    {
      href: `/projetos/${projectId}/cronograma`,
      label: "Cronograma",
      match: (path: string) =>
        path.endsWith("/cronograma") ||
        path.endsWith("/comentarios") ||
        path.endsWith("/historico"),
    },
  ];

  return (
    <nav className="-mx-1 flex gap-2 overflow-x-auto border-b border-line-subtle px-1 pb-3 scrollbar-minimal">
      {tabs.map((tab) => {
        const active = tab.match(pathname);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "shrink-0 rounded-lg px-3 py-2 text-sm font-medium transition",
              active
                ? "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                : "text-muted hover:bg-hover hover:text-ink",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
