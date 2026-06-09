import { describe, it, expect } from "vitest";
import {
  zonedToUtc,
  utcToZonedInput,
  tzOffsetMs,
  isValidTimezone,
} from "./timezone";

describe("timezone conversion", () => {
  it("interprets a naive local time in the given zone (EDT, summer)", () => {
    // 9:00 AM in Toronto on a summer date is EDT (UTC-4) → 13:00 UTC.
    expect(zonedToUtc("2026-07-01T09:00", "America/Toronto").toISOString()).toBe(
      "2026-07-01T13:00:00.000Z",
    );
  });

  it("handles standard time (EST, winter, UTC-5)", () => {
    expect(zonedToUtc("2026-01-15T09:00", "America/Toronto").toISOString()).toBe(
      "2026-01-15T14:00:00.000Z",
    );
  });

  it("differs by zone for the same wall-clock input", () => {
    const t = "2026-07-01T09:00";
    const tor = zonedToUtc(t, "America/Toronto").toISOString();
    const la = zonedToUtc(t, "America/Los_Angeles").toISOString();
    expect(tor).toBe("2026-07-01T13:00:00.000Z"); // EDT -4
    expect(la).toBe("2026-07-01T16:00:00.000Z"); // PDT -7
  });

  it("UTC is identity", () => {
    expect(zonedToUtc("2026-07-01T09:00", "UTC").toISOString()).toBe(
      "2026-07-01T09:00:00.000Z",
    );
  });

  it("round-trips utc → input → utc in a zone", () => {
    const tz = "America/Toronto";
    const input = "2026-09-20T18:30";
    const utc = zonedToUtc(input, tz);
    expect(utcToZonedInput(utc, tz)).toBe(input);
  });

  it("offset is -240 min for Toronto in July, -300 in January", () => {
    expect(tzOffsetMs(Date.parse("2026-07-01T12:00:00Z"), "America/Toronto")).toBe(-240 * 60000);
    expect(tzOffsetMs(Date.parse("2026-01-01T12:00:00Z"), "America/Toronto")).toBe(-300 * 60000);
  });

  it("validates timezones", () => {
    expect(isValidTimezone("America/Toronto")).toBe(true);
    expect(isValidTimezone("Not/AZone")).toBe(false);
  });
});
