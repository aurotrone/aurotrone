// oxfmt-ignore
import { emptyReply, mock, queueTask, source } from "./o-state-read-worker.test-harness.js";
import { expect, it } from "vitest";
import { closeOStateDatabaseByPathAsync } from "./o-state-db-cache.js";
import { executeExistingOStateRead } from "./o-state-db-readonly.js";

it("uses completed admission for later resource closes through the same pool owner", async () => {
  const { pathname, options } = source();
  mock.capabilities.mockReturnValue({
    explicitSqliteCloseReleasesNativeResources: false,
    decided: false,
    reason: "admission pending",
  });
  const early = queueTask();
  early.result.resolve(emptyReply);
  await executeExistingOStateRead(options, { type: "backup.runs" });
  await closeOStateDatabaseByPathAsync(pathname);
  expect(mock.rotate).toHaveBeenCalledOnce();
  expect(mock.closeResources).not.toHaveBeenCalled();

  mock.capabilities.mockReturnValue({
    explicitSqliteCloseReleasesNativeResources: true,
    decided: true,
    reason: "native close confirmed",
  });
  const admitted = queueTask();
  admitted.result.resolve(emptyReply);
  await executeExistingOStateRead(options, { type: "backup.runs" });
  const request = await admitted.captured;
  await closeOStateDatabaseByPathAsync(pathname);
  expect(mock.closeResources).toHaveBeenCalledExactlyOnceWith(request.expectedIdentity);
  expect(mock.rotate).toHaveBeenCalledOnce();
  expect(mock.create).toHaveBeenCalledOnce();
  expect(mock.closePool).not.toHaveBeenCalled();
});
