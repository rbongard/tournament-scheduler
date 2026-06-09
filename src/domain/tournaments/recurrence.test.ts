import { describe, it, expect } from "vitest";
import { recurrenceDates } from "./recurrence";

const weekday = (local: string) =>
  new Date(local + ":00Z").getUTCDay(); // 0=Sun … 6=Sat

describe("recurrenceDates", () => {
  it("one-time → a single date regardless of count", () => {
    expect(recurrenceDates("2026-06-06T11:00", "NONE", 5)).toEqual([
      "2026-06-06T11:00",
    ]);
  });

  it("weekly keeps the same weekday and time", () => {
    const dates = recurrenceDates("2026-06-06T11:00", "WEEKLY", 4); // Sat
    expect(dates).toEqual([
      "2026-06-06T11:00",
      "2026-06-13T11:00",
      "2026-06-20T11:00",
      "2026-06-27T11:00",
    ]);
    expect(dates.every((d) => weekday(d) === weekday(dates[0]))).toBe(true);
  });

  it("biweekly steps by 14 days", () => {
    expect(recurrenceDates("2026-06-06T11:00", "BIWEEKLY", 3)).toEqual([
      "2026-06-06T11:00",
      "2026-06-20T11:00",
      "2026-07-04T11:00",
    ]);
  });

  it("monthly steps by one calendar month (same date number)", () => {
    expect(recurrenceDates("2026-01-15T18:30", "MONTHLY", 3)).toEqual([
      "2026-01-15T18:30",
      "2026-02-15T18:30",
      "2026-03-15T18:30",
    ]);
  });

  it("clamps occurrences to a sane maximum and minimum", () => {
    expect(recurrenceDates("2026-06-06T11:00", "WEEKLY", 999)).toHaveLength(52);
    expect(recurrenceDates("2026-06-06T11:00", "WEEKLY", 0)).toHaveLength(1);
  });

  it("rejects an invalid base", () => {
    expect(() => recurrenceDates("nope", "WEEKLY", 2)).toThrow();
  });
});
