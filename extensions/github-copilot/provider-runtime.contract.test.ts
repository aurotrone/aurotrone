import { describeGithubCopilotProviderRuntimeContract } from "o/plugin-sdk/provider-test-contracts";
import manifest from "./o.plugin.json" with { type: "json" };

describeGithubCopilotProviderRuntimeContract(
  () => import("./index.js"),
  manifest.modelCatalog.providers["github-copilot"],
);
