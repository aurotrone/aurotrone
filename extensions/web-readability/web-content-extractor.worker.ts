import type {
  WebContentExtractionRequest,
  WebContentExtractionResult,
} from "o/plugin-sdk/web-content-extractor";
import { serveWorkerTasks } from "o/plugin-sdk/worker-task-server";
import { extractReadabilityContent } from "./web-content-extractor.runtime.js";

serveWorkerTasks<WebContentExtractionResult | null, WebContentExtractionRequest>(
  extractReadabilityContent,
);
