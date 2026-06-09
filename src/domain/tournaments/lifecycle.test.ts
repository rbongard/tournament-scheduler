import { describe, it, expect } from "vitest";
import {
  canTransition,
  assertTransition,
  isSignupOpen,
  signupClosedReason,
} from "./lifecycle";

describe("lifecycle transitions", () => {
  it("allows valid transitions", () => {
    expect(canTransition("DRAFT", "OPEN")).toBe(true);
    expect(canTransition("OPEN", "LOCKED")).toBe(true);
    expect(canTransition("LOCKED", "IN_PROGRESS")).toBe(true);
    expect(canTransition("IN_PROGRESS", "COMPLETED")).toBe(true);
    expect(canTransition("OPEN", "CANCELLED")).toBe(true);
  });

  it("rejects invalid transitions", () => {
    expect(canTransition("DRAFT", "COMPLETED")).toBe(false);
    expect(canTransition("COMPLETED", "OPEN")).toBe(false);
    expect(canTransition("CANCELLED", "OPEN")).toBe(false);
    expect(() => assertTransition("DRAFT", "LOCKED")).toThrow();
  });
});

describe("isSignupOpen", () => {
  const now = new Date("2026-07-01T12:00:00Z");

  it("open within the window", () => {
    expect(
      isSignupOpen(
        {
          status: "OPEN",
          signupOpensAt: new Date("2026-06-20T00:00:00Z"),
          signupClosesAt: new Date("2026-07-01T18:00:00Z"),
        },
        now,
      ),
    ).toBe(true);
  });

  it("closed before the window opens", () => {
    const t = {
      status: "OPEN" as const,
      signupOpensAt: new Date("2026-07-05T00:00:00Z"),
      signupClosesAt: null,
    };
    expect(isSignupOpen(t, now)).toBe(false);
    expect(signupClosedReason(t, now)).toContain("Signup opens");
  });

  it("closed after the window closes", () => {
    const t = {
      status: "OPEN" as const,
      signupOpensAt: null,
      signupClosesAt: new Date("2026-06-30T00:00:00Z"),
    };
    expect(isSignupOpen(t, now)).toBe(false);
    expect(signupClosedReason(t, now)).toBe("Signup has closed");
  });

  it("not open in DRAFT/CANCELLED/LOCKED", () => {
    expect(isSignupOpen({ status: "DRAFT" }, now)).toBe(false);
    expect(signupClosedReason({ status: "DRAFT" }, now)).toBe("Not published yet");
    expect(isSignupOpen({ status: "LOCKED" }, now)).toBe(false);
    expect(isSignupOpen({ status: "CANCELLED" }, now)).toBe(false);
  });
});
