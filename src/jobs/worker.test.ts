import { describe, expect, it } from "vitest";
import { msUntilNextRun } from "./worker";

describe("msUntilNextRun", () => {
  it("waits until today's run hour when it is still ahead", () => {
    expect(msUntilNextRun(new Date("2026-12-04T03:00:00Z"), 4)).toBe(60 * 60_000);
  });
  it("rolls over to tomorrow once the run hour has passed", () => {
    expect(msUntilNextRun(new Date("2026-12-04T04:00:00Z"), 4)).toBe(24 * 60 * 60_000);
  });
});
