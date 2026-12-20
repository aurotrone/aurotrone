import { createRequire } from "node:module";

export function loadProxyline(): typeof import("@o/proxyline") {
  const require = createRequire(import.meta.url);
  // SAFETY: The pinned package's public root is described by this import type.
  return require("@o/proxyline") as typeof import("@o/proxyline");
}
