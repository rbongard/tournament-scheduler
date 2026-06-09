import { describe, it, expect } from "vitest";
import {
  isValidOffset,
  offsetToMinutes,
  offsetToMs,
  subtractOffset,
  offsetLabel,
  sortOffsetsDesc,
} from "./offset";

describe("offset parsing", () => {
  it("parses units to minutes", () => {
    expect(offsetToMinutes("30m")).toBe(30);
    expect(offsetToMinutes("6h")).toBe(360);
    expect(offsetToMinutes("24h")).toBe(1440);
    expect(offsetToMinutes("14d")).toBe(20160);
    expect(offsetToMinutes("1w")).toBe(10080);
  });

  it("is case-insensitive and tolerates whitespace", () => {
    expect(offsetToMinutes(" 6H ")).toBe(360);
  });

  it("validates and rejects bad input", () => {
    expect(isValidOffset("24h")).toBe(true);
    expect(isValidOffset("3x")).toBe(false);
    expect(isValidOffset("h")).toBe(false);
    expect(() => offsetToMinutes("soon")).toThrow();
  });

  it("converts to ms and subtracts from a base date", () => {
    expect(offsetToMs("1h")).toBe(3_600_000);
    const start = new Date("2026-07-01T18:00:00Z");
    expect(subtractOffset(start, "6h").toISOString()).toBe("2026-07-01T12:00:00.000Z");
    expect(subtractOffset(start, "1d").toISOString()).toBe("2026-06-30T18:00:00.000Z");
  });

  it("produces human labels", () => {
    expect(offsetLabel("24h")).toBe("1 day before");
    expect(offsetLabel("48h")).toBe("2 days before");
    expect(offsetLabel("6h")).toBe("6 hours before");
    expect(offsetLabel("30m")).toBe("30 minutes before");
  });

  it("sorts earliest (largest) first", () => {
    expect(sortOffsetsDesc(["6h", "24h", "1h"])).toEqual(["24h", "6h", "1h"]);
  });
});
