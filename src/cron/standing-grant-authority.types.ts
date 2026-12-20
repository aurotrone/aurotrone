import type { OStateWorkerContext } from "../state/o-state-worker-context.types.js";
import type { CronRunReceiptHandle } from "./store/run-receipt.types.js";

export type CronStandingGrantAuthority = {
  context: OStateWorkerContext;
  handle: CronRunReceiptHandle;
  assertCurrent: () => void;
};
