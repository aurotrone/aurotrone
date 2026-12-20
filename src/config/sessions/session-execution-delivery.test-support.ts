import type {
  AgentDatabaseExecutionScope,
  OAgentDatabaseExecution,
} from "../../state/o-agent-execution-contract.js";

type ExecutionModule = typeof import("../../state/o-agent-execution.js");

export function decorateSessionExecutionCaptures(
  actual: ExecutionModule,
  decorateWorker: (worker: AgentDatabaseExecutionScope) => AgentDatabaseExecutionScope,
  release?: (owner: OAgentDatabaseExecution) => Promise<void>,
): Pick<
  ExecutionModule,
  "captureOAgentDatabaseExecution" | "captureOAgentDatabaseExecutionAsync"
> {
  const decorate = <Execution extends OAgentDatabaseExecution>(
    owner: Execution,
  ): Execution => ({
    ...owner,
    get fileIdentity() {
      return owner.fileIdentity;
    },
    runExisting: (source, operation, options) =>
      owner.runExisting(source, (worker) => operation(decorateWorker(worker)), options),
    ...(release ? { release: () => release(owner) } : {}),
  });
  return {
    captureOAgentDatabaseExecution: (
      ...args: Parameters<typeof actual.captureOAgentDatabaseExecution>
    ) => decorate(actual.captureOAgentDatabaseExecution(...args)),
    captureOAgentDatabaseExecutionAsync: async (
      ...args: Parameters<typeof actual.captureOAgentDatabaseExecutionAsync>
    ) => decorate(await actual.captureOAgentDatabaseExecutionAsync(...args)),
  };
}
