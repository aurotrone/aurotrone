import { vi } from "vitest";
import * as existingWrites from "../../state/o-state-db-existing-write.js";

export function beforeIntentWriteAdmission(operation: () => void) {
  const write = existingWrites.runExistingOStateWriteTransaction;
  vi.spyOn(existingWrites, "runExistingOStateWriteTransaction").mockImplementation(
    (mutate, options, contract) => {
      if (contract.operationLabel === "gateway.restart-intent.write") {
        operation();
      }
      return write(mutate, options, contract);
    },
  );
}
