import {
  captureGitHubPublicationLifecycle,
  prepareGitHubPublicationMaintenanceRead,
} from "./github-publication-receipts.js";
import { executeExistingOStateRead } from "./o-state-db-readonly.js";
import {
  captureOStateReadContext,
  captureOStateReadWorkerContext,
} from "./o-state-worker-context.js";

type PublicationIdentity = Parameters<typeof captureGitHubPublicationLifecycle>[1];

export async function prepareGitHubPublicationSessionLifecycle(input: PublicationIdentity) {
  const authority = captureGitHubPublicationLifecycle(captureOStateReadContext(), input);
  if (!authority.loaded) {
    authority.observe(await readGitHubPublicationSessionLifecycleInWorker(input));
  }
  return { readCurrent: authority.readCurrent };
}

export async function readGitHubPublicationSessionLifecycleInWorker(input: PublicationIdentity) {
  const { publicationKind, requestId } = input;
  const result = await executeExistingOStateRead(
    {},
    { type: "githubPublication.lifecycle", publicationKind, requestId },
    { current: true },
  );
  if (!result) {
    throw new Error("GitHub publication requester metadata is unavailable.");
  }
  return result.lifecycle;
}

export async function prepareUnfinishedGitHubPublicationKeys(env?: NodeJS.ProcessEnv) {
  const context = captureOStateReadWorkerContext({ env });
  return prepareGitHubPublicationMaintenanceRead(context.admission, async () => {
    const result = await executeExistingOStateRead(
      { env },
      { type: "githubPublications.maintenanceKeys", input: undefined },
      { context, current: true },
    );
    return result?.sessionKeys ?? [];
  });
}
