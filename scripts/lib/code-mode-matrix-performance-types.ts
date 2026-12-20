import type { OConfig } from "../../src/config/types.o.js";
import type { GatewayMatrixTrace } from "./code-mode-matrix-gateway.ts";

export type MatrixPerformanceEvaluation = {
  workspace: string;
  trace: GatewayMatrixTrace;
  receipts: readonly unknown[];
  taskResponseAt?: number;
  taskRecords?: readonly unknown[];
};

export type MatrixPerformanceFixture = {
  prompt: string;
  rubricVersion: string;
  pluginSource?: string;
  requiredTools: readonly string[];
  allowedTools: readonly string[];
  deliveredFiles: readonly string[];
  workspaceFiles?: Record<string, string>;
  configPatch?: OConfig;
  inspectSubagents?: boolean;
  evaluate: (params: MatrixPerformanceEvaluation) => Promise<Record<string, boolean>>;
};
