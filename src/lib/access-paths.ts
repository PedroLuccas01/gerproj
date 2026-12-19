export function isManagementOnlyPath(pathname: string) {
  if (
    pathname.startsWith("/burndown") ||
    pathname.startsWith("/carga") ||
    pathname.startsWith("/colaboradores") ||
    pathname.startsWith("/clientes") ||
    pathname.startsWith("/historico")
  ) {
    return true;
  }
  return /^\/projetos\/[^/]+$/.test(pathname);
}

export function isAdminOnlyPath(pathname: string) {
  return (
    pathname === "/caixa" ||
    pathname.startsWith("/caixa/") ||
    pathname === "/custos" ||
    pathname.startsWith("/custos/") ||
    pathname === "/configuracoes" ||
    pathname.startsWith("/configuracoes/")
  );
}
