import { describeSglangProviderDiscoveryContract } from "o/plugin-sdk/provider-test-contracts";

describeSglangProviderDiscoveryContract({
  load: () => import("./index.js"),
});
