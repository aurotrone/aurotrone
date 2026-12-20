import { createLazyRuntimeModule } from "o/plugin-sdk/lazy-runtime";

export const getChromeMcpModule = createLazyRuntimeModule(() => import("./chrome-mcp.js"));
