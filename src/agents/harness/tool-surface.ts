export function agentHarnessBuildsOTools(harnessId: string): boolean {
  return harnessId === "codex" || harnessId === "copilot";
}

export function agentHarnessExposesOTools(harnessId: string): boolean {
  return harnessId === "aurotrone" || agentHarnessBuildsOTools(harnessId);
}
