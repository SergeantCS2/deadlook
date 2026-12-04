import { describe, expect, it } from "vitest";
import { DeadlockApiError } from "./client";
import { guardOptOut } from "./guard";

describe("guardOptOut", () => {
  it("wraps data", async () => {
    expect(await guardOptOut(Promise.resolve(5))).toEqual({ optedOut: false, data: 5 });
  });
  it("turns a 403 into a value", async () => {
    expect(await guardOptOut(Promise.reject(new DeadlockApiError(403, "/x")))).toEqual({ optedOut: true });
  });
  it("rethrows other errors so they are not cached", async () => {
    await expect(guardOptOut(Promise.reject(new DeadlockApiError(500, "/x")))).rejects.toThrow("500");
  });
});
