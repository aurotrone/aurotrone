import {
  createRetainedOperation,
  type RetainedOperation,
} from "@aurotrone/worker-runtime/lifecycle";
import type {
  OStateReadAuthority,
  OStateReadLocation,
  OStateReadOutcome,
} from "./o-state-read.types.js";

export function observeAsyncFixture<T>(run: () => Promise<T>): RetainedOperation<T> {
  const completion = createRetainedOperation<T>(() => undefined);
  try {
    void run().then(completion.resolve, completion.reject);
  } catch (error) {
    completion.reject(error);
  }
  return completion.operation;
}

export function retainFixturePreparation<T>(preparation: RetainedOperation<T>) {
  const close = createRetainedOperation<void>(() => {
    if (preparation.read().status !== "pending") {
      close.resolve(undefined);
    }
  });
  void preparation.result.then(
    () => close.operation.service(),
    () => close.operation.service(),
  );
  return { ...preparation, startClose: () => close.operation };
}

export function createReadWorkerFixture(
  read: (
    source: OStateReadLocation,
    authority: OStateReadAuthority,
  ) => Promise<OStateReadOutcome>,
  close: () => Promise<void>,
) {
  return {
    captureOStateReadSource: () => ({
      createTransport: () => ({
        startRead: async (
          source: OStateReadLocation,
          authority: OStateReadAuthority,
        ) => {
          authority.assertCurrent();
          return await read(source, authority);
        },
        startValidateFresh: async (
          _context: OStateReadLocation["context"],
          authority: OStateReadAuthority,
        ) => authority.assertCurrent(),
        startClose: close,
      }),
      own: () => () => {},
    }),
  };
}
