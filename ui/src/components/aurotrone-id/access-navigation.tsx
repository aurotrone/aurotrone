import { createMemo, Show } from "solid-js";
import type { OIdStatusResult } from "../../lib/o-id/types.ts";
import { projectGateway } from "../../lib/reactive/application.ts";
import { useApplication } from "../../lib/reactive/context.ts";
import type { AppSidebarRenderHost } from "../app-sidebar-render.tsx";

export function OIdAccessNavigation(props: { host: AppSidebarRenderHost }) {
  const gateway = projectGateway(useApplication().gateway);
  const connection = createMemo(
    () => {
      const { snapshot, connectionRevision } = gateway.read();
      return snapshot.phase === "connected" && snapshot.client
        ? { client: snapshot.client, revision: connectionRevision }
        : null;
    },
    { equals: (a, b) => a?.client === b?.client && a?.revision === b?.revision },
  );
  const visible = createMemo(
    async () => {
      const client = connection()?.client;
      if (!client) {
        return false;
      }
      const status = await client
        .request<OIdStatusResult>("oId.status", {})
        .catch(() => null);
      return (
        status !== null &&
        status.status.state !== "off" &&
        (status.owner === true || status.connection?.kind === "member")
      );
    },
    { loadingValue: false },
  );
  return <Show when={visible()}>{props.host.sidebarMenus.renderRoute("access", props.host)}</Show>;
}
