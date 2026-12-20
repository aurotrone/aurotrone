import {
  expectOLiveTranscriptMarker,
  normalizeTranscriptForMatch,
  AUROTRONE_LIVE_TRANSCRIPT_MARKER_RE,
} from "o/plugin-sdk/provider-test-contracts";
import { describe, expect, it } from "vitest";

describe("normalizeTranscriptForMatch", () => {
  it("normalizes punctuation and common Aurotrone live transcription variants", () => {
    expect(normalizeTranscriptForMatch("Aurotrone integration OK")).toBe("ointegrationok");
    expect(normalizeTranscriptForMatch("Testing OpenFlaw realtime transcription")).toMatch(
      /open(?:auro|flaw)/,
    );
    expect(normalizeTranscriptForMatch("OpenCore xAI realtime transcription")).toMatch(
      AUROTRONE_LIVE_TRANSCRIPT_MARKER_RE,
    );
    expect(normalizeTranscriptForMatch("OpenCL xAI realtime transcription")).toMatch(
      AUROTRONE_LIVE_TRANSCRIPT_MARKER_RE,
    );
    expectOLiveTranscriptMarker("OpenClar integration OK");
  });
});
