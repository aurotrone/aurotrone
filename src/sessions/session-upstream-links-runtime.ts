import { assertSessionEntryCurrentAdmission } from "../config/sessions/session-entry-current-admission.js";
import type { SessionEntryCurrentCheck } from "../config/sessions/session-entry-current.types.js";
import { createSqliteWorkerOperationAdmission } from "../infra/sqlite-worker-operation-admission.js";
import { executeExistingOStateRead } from "../state/o-state-db-readonly.js";
import type { OStateDatabaseOptions } from "../state/o-state-db.js";
import { captureOStateWorkerContext } from "../state/o-state-worker-context.js";
import { runOStateWorkerOperation } from "../state/o-state-worker-store.js";
import {
  observeSessionUpstreamPresence,
  withSessionUpstreamPublication,
} from "./session-upstream-links-publication.js";
import type { SessionUpstreamLink } from "./session-upstream-links.kernel.js";
import type { SessionUpstreamSettlement } from "./session-upstream-links.worker-contract.js";

export type SessionUpstreamLinkReadSource = ReturnType<typeof captureSessionUpstreamLinkReadSource>;

export function captureSessionUpstreamLinkReadSource() {
  const context = captureOStateWorkerContext();
  return {
    context,
    present: context.admission.identity.key.startsWith("file:"),
    assertCurrent() {
      context.admission.assertCurrent();
    },
  };
}

export async function prepareSessionUpstreamLink(
  source: SessionUpstreamLinkReadSource,
  sessionKey: string,
  agentId: string,
): Promise<SessionUpstreamLink | undefined> {
  source.assertCurrent();
  if (!source.present) {
    return undefined;
  }
  const { context } = source;
  const result = await executeExistingOStateRead(
    { path: context.admission.databasePath, env: context.environment },
    { type: "sessionUpstream.read", input: { sessionKey, agentId } },
    { context, current: true },
  );
  source.assertCurrent();
  if (!result) {
    throw new Error("Session upstream source is unavailable");
  }
  return result.link;
}

export async function prepareSessionUpstreamPresence(
  source: SessionUpstreamLinkReadSource,
  sessionKey: string,
  agentId: string,
) {
  const presence = observeSessionUpstreamPresence(source.context, sessionKey, agentId);
  try {
    const link = await prepareSessionUpstreamLink(source, sessionKey, agentId);
    presence.seed(link !== undefined);
    return {
      link,
      current: presence.current,
      [Symbol.dispose]: presence.release,
    };
  } catch (error) {
    presence.release();
    throw error;
  }
}

export function settleSessionUpstreamLink(
  expected: SessionUpstreamLink,
  settlement: SessionUpstreamSettlement,
  options: OStateDatabaseOptions & {
    assertCurrent: () => void;
    sessionEntryCurrent?: SessionEntryCurrentCheck;
  },
): Promise<boolean> {
  const context = captureOStateWorkerContext(options);
  const { assertCurrent, sessionEntryCurrent } = options;
  const input = {
    expected,
    settlement,
    sessionEntryCurrentSource: sessionEntryCurrent?.source,
  };
  return runOStateWorkerOperation(
    context,
    (scope) => scope.execute({ type: "sessionUpstream.settle", input }),
    {
      assertCurrent,
      createAdmission: withSessionUpstreamPublication(
        () => ({
          nativeLocations: [context.admission.databasePath],
          admission: createSqliteWorkerOperationAdmission((request, grant) => {
            if (request.stage !== "transaction" && request.stage !== "commit") {
              throw new Error("Upstream settlement requires transaction admission");
            }
            context.admission.assertCurrent();
            assertCurrent();
            assertSessionEntryCurrentAdmission(request, sessionEntryCurrent);
            grant();
          }),
        }),
        context,
      ),
    },
  );
}
