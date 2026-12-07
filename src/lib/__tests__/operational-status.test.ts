import { describe, it, expect } from "vitest";
import {
  needsDriftWarning,
  schedulerEarliestAt,
  terminalSweepState,
  analysisFailureCode,
} from "../monitoring/operational-status";
const due = Date.parse("2026-12-07T00:00:00Z");
describe("operational monitoring rules", () => {
  it("persists warning eligibility exactly at 12 overdue hours", () => {
    expect(needsDriftWarning(due, null, due + 12 * 60 * 60_000)).toBe(true);
    expect(needsDriftWarning(due, null, due + 12 * 60 * 60_000 - 1)).toBe(false);
  });
  it("does not warn when no radar should run", () => {
    expect(needsDriftWarning(null, null, due + 24 * 60 * 60_000)).toBe(false);
    expect(needsDriftWarning(due + 24 * 60 * 60_000, null, due)).toBe(false);
  });
  it("a successful sweep inside 12 hours suppresses warning", () => {
    expect(needsDriftWarning(due, "2026-12-07T11:00:00Z", due + 12 * 60 * 60_000)).toBe(false);
  });
  it("Free scheduler earliest start is 1440 minutes after prior run", () => {
    expect(schedulerEarliestAt("2026-12-07T00:00:00Z", 1440)).toBe(
      Date.parse("2026-12-08T00:00:00Z"),
    );
  });
  it("partial never appears as a completed successful sweep", () => {
    expect(terminalSweepState("partial")).toBe("partial");
    expect(terminalSweepState("completed")).toBe("completed");
  });
  it("AI HTTP 402 is explicitly identified as exhausted AI credits", () => {
    expect(analysisFailureCode({ status: 402 })).toBe("ai_credits_exhausted");
    expect(analysisFailureCode({ status: 503 })).toBe("analysis_failed");
  });
});
