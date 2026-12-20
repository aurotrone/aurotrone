import { vi } from "vitest";
import * as stateWorker from "../../state/o-state-worker-store.js";
import type { DomainScope } from "../../state/o-state-worker-store.types.js";

type OperationOptions = Parameters<typeof stateWorker.runOStateWorkerOperation>[2];

export function interceptWorktreeWorkerOperation(
  intercept: (execute: DomainScope["execute"]) => DomainScope["execute"],
  configure?: (options: OperationOptions) => OperationOptions,
) {
  const run = stateWorker.runOStateWorkerOperation;
  return vi
    .spyOn(stateWorker, "runOStateWorkerOperation")
    .mockImplementation((context, operation, options) =>
      run(
        context,
        (scope) => operation({ execute: intercept(scope.execute.bind(scope)) }),
        configure ? configure(options) : options,
      ),
    );
}
