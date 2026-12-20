import { afterEach, describe, expect, it } from "vitest";
import type { OConfig } from "../config/types.o.js";
import { resolveControlUiWebPushUrl, resolveNotificationLinkUrl } from "./control-ui-shared.js";
import { setOIdLinkOriginResolver } from "./o-id/auro-origin.js";

const PATHS = [
  "chat/research/thread%2E1",
  "ask/q1",
  "approve/exec%3Aa1",
  "automations?job=nightly&run=r1",
  "?oId=approve-browser",
  "?oId=move-keys",
  "access?member=member&device=iroh%3Apeer",
];
const publicOrigin = { gateway: { publicOrigin: "https://gateway.tailnet.example" } };

afterEach(() => setOIdLinkOriginResolver(undefined));

describe("notification link origin", () => {
  it.each(PATHS)("uses the auro's Aurotrone ID origin while remote access serves it: %s", (path) => {
    setOIdLinkOriginResolver(() => "https://studio-k7x2q.auros.example");
    expect(resolveNotificationLinkUrl(publicOrigin as OConfig, path)).toBe(
      `https://studio-k7x2q.auros.example/${path}`,
    );
  });

  it("keeps the Gateway's Control UI base path, which the loader forwards unchanged", () => {
    setOIdLinkOriginResolver(() => "https://studio-k7x2q.auros.example");
    const cfg = { gateway: { controlUi: { basePath: "/operator/" } } } as OConfig;
    expect(resolveNotificationLinkUrl(cfg, "ask/q1")).toBe(
      "https://studio-k7x2q.auros.example/operator/ask/q1",
    );
  });

  it.each(PATHS)(
    "falls back to gateway.publicOrigin when remote access is not serving: %s",
    (path) => {
      setOIdLinkOriginResolver(() => undefined);
      expect(resolveNotificationLinkUrl(publicOrigin as OConfig, path)).toBe(
        `https://gateway.tailnet.example/${path}`,
      );
    },
  );

  it("has no link without either origin", () => {
    expect(resolveNotificationLinkUrl({} as OConfig, "ask/q1")).toBeUndefined();
  });

  it("opens Web Push in the subscribing browser; loader browsers get no Gateway handoff", () => {
    const cfg = publicOrigin as OConfig;
    expect(resolveControlUiWebPushUrl(cfg, "ask/q1")).toBe(
      "ask/q1#gatewayUrl=wss%3A%2F%2Fgateway.tailnet.example",
    );
    expect(resolveControlUiWebPushUrl(cfg, "ask/q1", true)).toBe("ask/q1");
  });
});
