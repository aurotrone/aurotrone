// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildOToolFallbackText } from "./prompt-surface.js";

describe("buildOToolFallbackText", () => {
  it("does not invent tool names when the structured list is unavailable", () => {
    const text = buildOToolFallbackText({
      surface: "o_main",
    });

    expect(text).toMatch(/\S/);
    expect(text).not.toMatch(/\b[a-z]+_[a-z_]+\b/);
  });
});
