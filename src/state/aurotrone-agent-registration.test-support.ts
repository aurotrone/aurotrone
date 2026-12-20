import { afterEach, expect, vi } from "vitest";
import { useAutoCleanupTempDirTracker } from "../../test/helpers/temp-dir.js";
import { isSessionStoreTopologyChange, sessionChanges } from "../sessions/session-row-changes.js";
import type { OAgentDatabaseRegistrationCommit } from "./o-agent-db-contract.js";
import * as registryListing from "./o-agent-db-registry-listing.js";
import {
  closeOAgentDatabasesAsync,
  closeOAgentDatabasesForTest,
  resolveOAgentSqlitePath,
} from "./o-agent-db.js";
import {
  captureOStateDatabaseReadAdmission,
  closeOStateDatabaseAsync,
} from "./o-state-db-cache.js";
import {
  closeOStateDatabaseForTest,
  openOStateDatabase,
} from "./o-state-db.js";

export function useRegistrationFixture(beforeCleanup = () => {}) {
  const subscriptions = new Set<() => void>();
  const tempDirs = useAutoCleanupTempDirTracker((cleanup) =>
    afterEach(async () => {
      beforeCleanup();
      for (const stop of subscriptions) {
        stop();
      }
      subscriptions.clear();
      vi.restoreAllMocks();
      await closeOAgentDatabasesAsync();
      await closeOStateDatabaseAsync();
      closeOAgentDatabasesForTest();
      closeOStateDatabaseForTest();
      cleanup();
    }),
  );
  function createFixture(
    env = { AUROTRONE_STATE_DIR: tempDirs.make("o-registration-commit-") },
  ) {
    const shared = openOStateDatabase({ env });
    const options = { agentId: "registration-commit", env };
    const target = { ...options, path: resolveOAgentSqlitePath(options) };
    const admission = captureOStateDatabaseReadAdmission(shared.path);
    const receipt: OAgentDatabaseRegistrationCommit = {
      agentId: target.agentId,
      agentPath: target.path,
      stateDatabasePath: shared.path,
      stateDatabaseIdentity: admission.identity.key,
    };
    const registrations = () => registryListing.readRegisteredAgentDatabases({ env }, false);
    const capture = (
      overrides: Partial<
        Parameters<typeof registryListing.captureOAgentDatabaseRegistration>[0]
      > = {},
    ) =>
      registryListing.captureOAgentDatabaseRegistration({
        agentId: target.agentId,
        agentPath: target.path,
        admission,
        ...overrides,
      });
    const entries = [expect.objectContaining({ agentId: target.agentId, path: target.path })];
    return { env, shared, target, admission, receipt, registrations, capture, entries };
  }
  function observeStores(database: ReturnType<typeof openOStateDatabase>) {
    const trace: Array<{ kind: "commit" | "stores"; inTransaction: boolean }> = [];
    const facts: boolean[] = [];
    subscriptions.add(
      sessionChanges.subscribeFacts((change) => {
        if (isSessionStoreTopologyChange(change)) {
          facts.push(registryListing.isOAgentDatabaseRegistryChange(change));
        }
      }),
    );
    const stop = sessionChanges.subscribe((change) => {
      if (isSessionStoreTopologyChange(change)) {
        trace.push({ kind: "stores", inTransaction: database.db.isTransaction });
      }
    });
    subscriptions.add(stop);
    return { trace, stop, facts };
  }
  return { createFixture, observeStores };
}
