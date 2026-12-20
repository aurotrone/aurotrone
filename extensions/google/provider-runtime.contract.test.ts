import { describeGoogleProviderRuntimeContract } from "o/plugin-sdk/provider-test-contracts";

describeGoogleProviderRuntimeContract(() => import("./index.js"));
