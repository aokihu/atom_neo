export type MenuRoute =
  | { name: "home" }
  | { name: "session" }
  | { name: "history" }
  | { name: "core-server" }
  | { name: "gateway-real"; back: "home" | "configure" }
  | { name: "configure" }
  | { name: "backup" }
  | { name: "backup-export" }
  | { name: "backup-import" };

export function pageTitleFor(route: MenuRoute): string {
  switch (route.name) {
    case "home": return "Home";
    case "session": return "Session";
    case "history": return "Session / History";
    case "core-server": return "Session / Core Server";
    case "gateway-real": return "Gateway";
    case "configure": return "Configure";
    case "backup": return "Backup";
    case "backup-export": return "Backup Export";
    case "backup-import": return "Backup Import";
  }
}

export function routeFor(initial: "home" | "configure" | "gateway", hasConfig: boolean): MenuRoute {
  if (initial === "configure") return { name: "configure" };
  if (initial === "gateway") {
    return hasConfig
      ? { name: "gateway-real", back: "configure" }
      : { name: "configure" };
  }
  return { name: "home" };
}

/**
 * Parent context not already represented by the page title. Returning undefined
 * removes the breadcrumb row entirely; only Gateway configuration, Workspace,
 * Providers and Theme need a parent trail.
 */
export function breadcrumbFor(route: MenuRoute): string | undefined {
  switch (route.name) {
    case "home":
    case "session":
    case "history":
    case "core-server":
    case "configure":
    case "backup":
    case "backup-export":
    case "backup-import":
      return undefined;
    case "gateway-real":
      return route.back === "home" ? "Home / Gateway" : "Home / Configure / Gateway";
  }
}
