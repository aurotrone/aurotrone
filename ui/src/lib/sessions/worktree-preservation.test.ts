import { describe, expect, it } from "vitest";
import {
  formatPreservedWorktreeConfirmation,
  formatPreservedWorktreesNotice,
} from "./worktree-preservation.ts";

describe("preserved session worktree presentation", () => {
  it("formats single and batch guidance with the preserved reasons", () => {
    const busy = {
      id: "wt-busy",
      branch: "o/busy-task",
      path: "/worktrees/busy-task",
      reason: "busy" as const,
    };
    const snapshot = {
      id: "wt-snapshot",
      branch: "o/snapshot-task",
      path: "/worktrees/snapshot-task",
      reason: "snapshot-failed" as const,
    };

    expect(formatPreservedWorktreeConfirmation(busy)).toBe(
      "Session needs attention: workspace is busy.",
    );
    expect(formatPreservedWorktreeConfirmation(snapshot)).toBe(
      "Session needs attention: couldn’t save a recovery snapshot of the workspace.",
    );
    expect(formatPreservedWorktreesNotice([busy, snapshot])).toBe(
      "Managed worktrees:\no/busy-task — workspace is busy\no/snapshot-task — couldn’t save a recovery snapshot of the workspace",
    );
  });
});
