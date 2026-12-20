#!/usr/bin/env -S node --import tsx
import { pathToFileURL } from "node:url";
import {
  buildOReleaseClawHubPlan,
  parseOReleaseClawHubPlanArgs,
} from "./lib/o-release-clawhub-plan.ts";

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = parseOReleaseClawHubPlanArgs(process.argv.slice(2));
  const plan = await buildOReleaseClawHubPlan(args);
  console.log(JSON.stringify(plan, null, 2));
}
