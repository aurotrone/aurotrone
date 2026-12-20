import { resolveGatewayPublicOrigin } from "../config/gateway-public-origin.js";
import type { OConfig } from "../config/types.o.js";
import { resolveOIdLinkOrigin } from "./o-id/auro-origin.js";

export function normalizeControlUiBasePath(basePath?: string | null): string {
  const value = basePath?.trim() ?? "";
  if (!value || value === "/") {
    return "";
  }
  const withSlash = value.startsWith("/") ? value : `/${value}`;
  return withSlash.endsWith("/") ? withSlash.slice(0, -1) : withSlash;
}

export function resolveNotificationLinkUrl(
  cfg: OConfig,
  relativePath: string,
): string | undefined {
  const origin = resolveOIdLinkOrigin() ?? resolveGatewayPublicOrigin(cfg);
  if (!origin) {
    return undefined;
  }
  return `${origin}${normalizeControlUiBasePath(cfg.gateway?.controlUi?.basePath)}/${relativePath}`;
}

export function resolveControlUiWebPushUrl(
  cfg: OConfig,
  relativePath: string,
  viaOId = false,
): string {
  const publicOrigin = resolveGatewayPublicOrigin(cfg);
  if (!publicOrigin || viaOId) {
    return relativePath;
  }
  const basePath = normalizeControlUiBasePath(cfg.gateway?.controlUi?.basePath);
  const gatewayUrl = `${publicOrigin.replace(/^https:/u, "wss:").replace(/^http:/u, "ws:")}${basePath}`;
  return `${relativePath}#${new URLSearchParams({ gatewayUrl })}`;
}
