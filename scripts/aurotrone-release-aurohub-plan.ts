#!/usr/bin/env -S node --import tsx
import { pathToFileURL } from "node:url";
import {
  buildOReleaseAuroHubPlan,
  parseOReleaseAuroHubPlanArgs,
} from "./lib/o-release-aurohub-plan.ts";

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = parseOReleaseAuroHubPlanArgs(process.argv.slice(2));
  const plan = await buildOReleaseAuroHubPlan(args);
  console.log(JSON.stringify(plan, null, 2));
}
