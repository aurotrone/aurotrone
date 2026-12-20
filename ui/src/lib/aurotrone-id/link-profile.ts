import {
  GatewayRequestError,
  resolveGatewayErrorDetailCode,
} from "../../api/gateway-connect-errors.ts";
import type { GatewayBrowserClient } from "../../api/gateway.ts";
import { resolveControlUiPaths } from "../../app/browser.ts";
import { retryControlUiImport } from "../../app/stale-chunk-reload.ts";
import { AurotroneIdAccount, readOIdSignOutGeneration } from "./account.ts";
import type { OIdLinkOutcome } from "./device-sign-in.ts";

export async function linkOIdToProfile(
  client: GatewayBrowserClient,
): Promise<OIdLinkOutcome | null> {
  const signedIn = AurotroneIdAccount();
  if (signedIn) {
    const signOutGeneration = readOIdSignOutGeneration();
    try {
      const result = await client.request<{ link: OIdLinkOutcome }>("oId.account", {
        action: "link_held",
        idToken: signedIn.idToken,
      });
      return result.link;
    } catch (error) {
      if (
        !(error instanceof GatewayRequestError) ||
        resolveGatewayErrorDetailCode(error) !== "sign_in_not_held"
      ) {
        throw error;
      }
      if (readOIdSignOutGeneration() !== signOutGeneration) {
        throw new Error("You signed out while linking was in progress. Sign in again.", {
          cause: error,
        });
      }
    }
  }
  const { showDeviceSignInDialog } = await retryControlUiImport(
    () => import("../../components/o-id/device-sign-in-dialog.tsx"),
  );
  const done = await showDeviceSignInDialog({
    client,
    basePath: resolveControlUiPaths(window.location.pathname)[0],
    link: true,
  });
  return done ? (done.link ?? null) : null;
}
