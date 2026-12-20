import "./bash-process-registry.js";

type BashProcessRegistryTestApi = {
  resetProcessRegistryForTests(): void;
};

const testApi = (globalThis as Record<PropertyKey, unknown>)[
  Symbol.for("o.bashProcessRegistryTestApi")
] as BashProcessRegistryTestApi;

export function resetProcessRegistryForTests(): void {
  testApi.resetProcessRegistryForTests();
}
