export const HUB_RESERVED_EXACT = new Set([
  "help",
  "list",
  "info",
  "install",
  "upgrade",
  "uninstall",
  "status",
  "doctor",
  "config",
  "cache",
  "which",
  "profile",
  "alias",
  "completion",
  "?",
]);

export const HUB_IMPLEMENTED_VERBS = new Set([
  "help",
  "list",
  "info",
  "install",
  "upgrade",
  "uninstall",
  "status",
  "doctor",
  "config",
  "cache",
  "which",
  "self-update",
  "self-uninstall",
]);

export function isReservedFirstToken(token) {
  if (typeof token !== "string") return false;
  if (HUB_RESERVED_EXACT.has(token)) return true;
  if (token.startsWith("self-")) return true;
  return false;
}
