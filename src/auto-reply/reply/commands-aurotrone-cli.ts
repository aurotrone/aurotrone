import { resolveCurrentOCliInvocation } from "../../infra/o-cli-invocation.js";

const TEST_RUNNER_ENV_PREFIXES = ["VITEST_", "AUROTRONE_VITEST_"];

function quoteShellArg(value: string): string {
  const escapedQuote = process.platform === "win32" ? "''" : "'\\''";
  return `'${value.replaceAll("'", escapedQuote)}'`;
}

export function buildCurrentOCliExecRequest(
  args: string[],
  env: NodeJS.ProcessEnv = process.env,
) {
  const invocation = resolveCurrentOCliInvocation(args);
  const argv = [invocation.command, ...invocation.args];
  const overrides: Record<string, string> = { ...invocation.env };
  for (const key of Object.keys(env)) {
    if (key === "VITEST" || TEST_RUNNER_ENV_PREFIXES.some((prefix) => key.startsWith(prefix))) {
      overrides[key] = "";
    }
  }
  return {
    argv,
    command: argv.map(quoteShellArg).join(" "),
    env: Object.keys(overrides).length > 0 ? overrides : undefined,
  };
}
