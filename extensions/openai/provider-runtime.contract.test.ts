import { describeOpenAIProviderRuntimeContract } from "o/plugin-sdk/provider-test-contracts";
import manifest from "./o.plugin.json" with { type: "json" };

describeOpenAIProviderRuntimeContract(
  () => import("./index.js"),
  manifest.modelCatalog.providers.openai,
);
