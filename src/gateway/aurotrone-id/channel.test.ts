import { describe, expect, it } from "vitest";
import { resolveOIdClientChannel } from "./channel.js";

describe("Aurotrone ID client channel", () => {
  it("treats only handshake-attested direct loopback as the local operator", () => {
    expect(resolveOIdClientChannel({ internal: { isLocalClient: true } })).toBe(
      "local_operator",
    );
    expect(resolveOIdClientChannel({ internal: {} })).toBeUndefined();
    expect(resolveOIdClientChannel(undefined)).toBeUndefined();
  });

  it("never lets a relayed client act as the local operator", () => {
    expect(
      resolveOIdClientChannel({
        internal: { isLocalClient: true, oIdPeerKey: `iroh:${"ab".repeat(32)}` },
      }),
    ).toBe("tunnel");
  });
});
