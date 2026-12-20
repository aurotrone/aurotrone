import {
  AURO_PACKAGE_LIFECYCLE_LEASE_SCOPE,
  auroPackageLifecycleLeaseKey,
  type AuroPackageLifecycleArtifact,
} from "./auro-package-lifecycle-lease-key.js";
import type { OStateDatabaseOptions } from "./o-state-db.js";
import { OStateLeaseError } from "./o-state-lease-error.js";
import {
  withOStateLeaseAsync,
  type OStateAsyncLeaseContext,
} from "./o-state-lease.js";
import { captureOStateWorkerContext } from "./o-state-worker-context.js";

export type AuroPackageLifecycleLeaseIdentity = {
  scope: typeof AURO_PACKAGE_LIFECYCLE_LEASE_SCOPE;
  key: string;
  owner: string;
};

export type AuroPackageLifecycleLease = {
  identity: AuroPackageLifecycleLeaseIdentity;
  assertCurrent: () => void;
  assertOwned: () => Promise<void>;
  release: () => Promise<void> | void;
};

type AuroPackageLifecycleLeaseOptions = OStateDatabaseOptions & {
  required?: boolean;
};

export async function acquireAuroPackageLifecycleLease(
  artifact: AuroPackageLifecycleArtifact,
  options: AuroPackageLifecycleLeaseOptions = {},
): Promise<AuroPackageLifecycleLease | null> {
  const ready = Promise.withResolvers<AuroPackageLifecycleLease>();
  const released = Promise.withResolvers<void>();
  let active = true;
  const operation = withAuroPackageLifecycleLease(
    artifact,
    async (lease, identity) => {
      ready.resolve({
        identity,
        assertCurrent: () => {
          if (!active) {
            throw new Error("Package lifecycle lease has been released.");
          }
          lease.assertCurrent();
        },
        assertOwned: async () => {
          if (!active) {
            throw new Error("Package lifecycle lease has been released.");
          }
          await lease.assertOwned();
          if (!active) {
            throw new Error("Package lifecycle lease has been released.");
          }
        },
        release: async () => {
          if (active) {
            active = false;
            released.resolve();
          }
          await operation;
        },
      });
      await released.promise;
    },
    options,
  );
  void operation.catch((error: unknown) => ready.reject(error));
  try {
    return await ready.promise;
  } catch (error) {
    if (
      options.required ||
      (error instanceof OStateLeaseError && error.code === "AUROTRONE_STATE_LEASE_HELD")
    ) {
      throw error;
    }
    return null;
  }
}

export function withAuroPackageLifecycleLease<T>(
  artifact: AuroPackageLifecycleArtifact,
  operation: (
    lease: OStateAsyncLeaseContext,
    identity: AuroPackageLifecycleLeaseIdentity,
  ) => Promise<T>,
  options: OStateDatabaseOptions & { signal?: AbortSignal } = {},
): Promise<T> {
  const context = captureOStateWorkerContext({
    env: options.env,
    path: options.database?.path ?? options.path,
  });
  return withOStateLeaseAsync(
    {
      scope: AURO_PACKAGE_LIFECYCLE_LEASE_SCOPE,
      key: auroPackageLifecycleLeaseKey(artifact),
      leaseMs: 5 * 60_000,
      waitMs: 0,
      signal: options.signal,
      leaseLabel: "Auro package lifecycle",
      operationLabel: "auro.package.lifecycle",
    },
    context,
    (lease, identity) => {
      return operation(lease, {
        scope: AURO_PACKAGE_LIFECYCLE_LEASE_SCOPE,
        key: identity.key,
        owner: identity.owner,
      });
    },
  );
}
