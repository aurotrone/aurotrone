import path from "node:path";
import { canonicalizePath } from "../../agents/utils/paths.js";
import {
  onTrustedInternalDiagnosticEvent,
  type DiagnosticSkillUsedEvent,
} from "../../infra/diagnostic-events.js";
import { createSubsystemLogger } from "../../logging/subsystem.js";
import { AsyncWorkScope } from "../../shared/async-work-scope.js";
import type { OStateDatabaseOptions } from "../../state/o-state-db.js";
import { captureOStateWorkerContext } from "../../state/o-state-worker-context.js";
import type { OStateWorkerContext } from "../../state/o-state-worker-context.types.js";
import { normalizeSkillIndexName } from "../discovery/skill-index.js";

const log = createSubsystemLogger("skills/usage");

export type SkillUsage = { useCount: number; lastUsedAtMs: number };

export async function readSkillUsage(
  options: Pick<OStateDatabaseOptions, "path" | "env">,
  skillFiles: readonly string[],
): Promise<Map<string, SkillUsage>> {
  const filesByCanonical = new Map<string, string[]>();
  for (const file of new Set(skillFiles)) {
    const canonical = canonicalizePath(file);
    filesByCanonical.set(canonical, [...(filesByCanonical.get(canonical) ?? []), file]);
  }
  const usage = new Map<string, SkillUsage>();
  if (filesByCanonical.size === 0) {
    return usage;
  }
  const context = captureOStateWorkerContext(options);
  const { executeOStateWorker } = await import("../../state/o-state-worker-store.js");
  const rows = await executeOStateWorker(context, {
    type: "skills.usage.read",
    input: { skillFiles: [...filesByCanonical.keys()] },
  });
  for (const row of rows) {
    for (const file of filesByCanonical.get(row.skillFile) ?? []) {
      usage.set(file, { useCount: row.useCount, lastUsedAtMs: row.lastUsedAtMs });
    }
  }
  return usage;
}

async function recordSkillUsage(
  event: Pick<DiagnosticSkillUsedEvent, "agentId" | "skillName" | "skillSource" | "ts"> & {
    skillFile?: string;
  },
  context: OStateWorkerContext,
): Promise<void> {
  const rawSkillFile = event.skillFile?.trim();
  if (!rawSkillFile || !path.isAbsolute(rawSkillFile)) {
    log.debug(`skipping skill usage without file identity: ${event.skillName}`);
    return;
  }
  const skillFile = canonicalizePath(path.resolve(rawSkillFile));
  const skillKey = normalizeSkillIndexName(event.skillName);
  if (!skillKey) {
    throw new Error(`Invalid skill name: ${event.skillName}`);
  }
  const { executeOStateWorker } = await import("../../state/o-state-worker-store.js");
  await executeOStateWorker(context, {
    type: "skills.usage.record",
    input: { ...event, skillFile, skillKey },
  });
}

let activeTrackers = 0;

export function isSkillUsageTracked(): boolean {
  return activeTrackers > 0;
}

export function registerSkillUsageTracking(
  options: Pick<OStateDatabaseOptions, "path" | "env"> = {},
): () => Promise<void> {
  const context = captureOStateWorkerContext(options);
  const work = new AsyncWorkScope();
  activeTrackers += 1;
  let closing: Promise<void> | undefined;
  const unregister = onTrustedInternalDiagnosticEvent(
    (event, metadata, privateData) => {
      if (closing || !metadata.trusted || event.type !== "skill.used") {
        return;
      }
      void work.track(async () => {
        try {
          await recordSkillUsage(
            { ...event, skillFile: privateData.skillUsage?.skillFile },
            context,
          );
        } catch (error) {
          log.warn(`failed to record skill usage: ${String(error)}`);
        }
      });
    },
    { include: ["skill.used"] },
  );
  return () => {
    if (!closing) {
      activeTrackers -= 1;
    }
    unregister();
    return (closing ??= AsyncWorkScope.runWhenAllIdle(
      () => [work],
      () => work.drain(),
    ));
  };
}
