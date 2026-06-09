import { describe, it, expect } from "vitest";
import {
  placeNewSignup,
  reconcileRoster,
  renumberNonConfirmed,
  rosterCounts,
  type Reg,
  type RosterConfig,
} from "./roster";

const config: RosterConfig = {
  capacity: 4,
  alternateSlots: 1,
  waitlistEnabled: true,
};

function reg(id: string, at: number, status: Reg["status"]): Reg {
  return { id, signedUpAt: at, status, alternateIndex: null, waitlistOrder: null };
}

describe("placeNewSignup", () => {
  it("fills confirmed slots first", () => {
    const regs = [reg("a", 1, "CONFIRMED"), reg("b", 2, "CONFIRMED")];
    expect(placeNewSignup(regs, config)?.status).toBe("CONFIRMED");
  });

  it("overflows to an alternate when confirmed is full", () => {
    const regs = ["a", "b", "c", "d"].map((id, i) => reg(id, i, "CONFIRMED"));
    const slot = placeNewSignup(regs, config);
    expect(slot?.status).toBe("ALTERNATE");
    expect(slot?.alternateIndex).toBe(1);
  });

  it("overflows to the waitlist when alternates are full", () => {
    const regs = [
      ...["a", "b", "c", "d"].map((id, i) => reg(id, i, "CONFIRMED")),
      reg("e", 5, "ALTERNATE"),
    ];
    const slot = placeNewSignup(regs, config);
    expect(slot?.status).toBe("WAITLIST");
    expect(slot?.waitlistOrder).toBe(1);
  });

  it("returns null when full and waitlist disabled", () => {
    const noWait = { ...config, waitlistEnabled: false };
    const regs = [
      ...["a", "b", "c", "d"].map((id, i) => reg(id, i, "CONFIRMED")),
      reg("e", 5, "ALTERNATE"),
    ];
    expect(placeNewSignup(regs, noWait)).toBeNull();
  });

  it("does not let a new signup take a confirmed slot reserved by a pending offer", () => {
    // 3 confirmed (1 vacancy) but that vacancy is reserved for an alternate offer
    const regs = [
      ...["a", "b", "c"].map((id, i) => reg(id, i, "CONFIRMED")),
      reg("e", 5, "ALTERNATE"),
    ];
    // reservedConfirmed = 1 → new signup must NOT be confirmed
    const slot = placeNewSignup(regs, config, 1);
    expect(slot?.status).not.toBe("CONFIRMED");
  });
});

describe("renumberNonConfirmed", () => {
  it("leaves confirmed vacancies open (never produces a CONFIRMED slot)", () => {
    const regs = [
      reg("a", 1, "CONFIRMED"),
      reg("b", 2, "WITHDRAWN"),
      reg("c", 3, "CONFIRMED"),
      { id: "e", signedUpAt: 5, status: "ALTERNATE" as const, alternateIndex: 1, waitlistOrder: null },
    ];
    const changes = renumberNonConfirmed(regs);
    expect(changes).toHaveLength(0);
    expect(changes.some((c) => c.status === "CONFIRMED")).toBe(false);
  });

  it("does NOT auto-promote waitlist → alternate when an alternate leaves", () => {
    // The alternate slot stays open; the waitlister keeps their tier (host-controlled).
    const regs = [
      ...["a", "b", "c", "d"].map((id, i) => reg(id, i, "CONFIRMED")),
      reg("e", 5, "WITHDRAWN"), // the alternate left
      { id: "f", signedUpAt: 6, status: "WAITLIST" as const, alternateIndex: null, waitlistOrder: 1 },
    ];
    const changes = renumberNonConfirmed(regs);
    expect(changes.find((c) => c.id === "f")).toBeUndefined(); // f stays WAITLIST#1, unchanged
  });

  it("preserves an explicit alternate→waitlist move (no reshuffle back)", () => {
    // Senior player x was deliberately put on the waitlist; junior y is the alternate.
    const regs = [
      { id: "x", signedUpAt: 1, status: "WAITLIST" as const, alternateIndex: null, waitlistOrder: 1 },
      { id: "y", signedUpAt: 2, status: "ALTERNATE" as const, alternateIndex: 1, waitlistOrder: null },
    ];
    const changes = renumberNonConfirmed(regs);
    expect(changes).toHaveLength(0); // both keep their tier despite x being more senior
  });

  it("renumbers contiguously within a tier and places an index-less newcomer last", () => {
    const regs = [
      { id: "a", signedUpAt: 1, status: "ALTERNATE" as const, alternateIndex: 2, waitlistOrder: null },
      { id: "b", signedUpAt: 2, status: "ALTERNATE" as const, alternateIndex: null, waitlistOrder: null }, // just moved in
    ];
    const changes = renumberNonConfirmed(regs);
    expect(changes.find((c) => c.id === "a")?.alternateIndex).toBe(1); // 2 → 1
    expect(changes.find((c) => c.id === "b")?.alternateIndex).toBe(2); // newcomer last
  });
});

describe("reconcileRoster promotions", () => {
  it("promotes the next alternate when a confirmed player leaves", () => {
    // a,b,c,d confirmed; e alternate; b withdrew.
    const regs = [
      reg("a", 1, "CONFIRMED"),
      reg("b", 2, "WITHDRAWN"),
      reg("c", 3, "CONFIRMED"),
      reg("d", 4, "CONFIRMED"),
      reg("e", 5, "ALTERNATE"),
    ];
    const changes = reconcileRoster(regs, config);
    const e = changes.find((c) => c.id === "e");
    expect(e?.status).toBe("CONFIRMED");
    expect(e?.promoted).toBe(true);
  });

  it("cascades: waitlist → alternate when an alternate is promoted", () => {
    const regs = [
      reg("a", 1, "WITHDRAWN"), // frees a confirmed slot
      reg("b", 2, "CONFIRMED"),
      reg("c", 3, "CONFIRMED"),
      reg("d", 4, "CONFIRMED"),
      reg("e", 5, "ALTERNATE"), // → CONFIRMED
      reg("f", 6, "WAITLIST"), // → ALTERNATE
    ];
    const changes = reconcileRoster(regs, config);
    expect(changes.find((c) => c.id === "e")?.status).toBe("CONFIRMED");
    const f = changes.find((c) => c.id === "f");
    expect(f?.status).toBe("ALTERNATE");
    expect(f?.alternateIndex).toBe(1);
    expect(f?.promoted).toBe(true);
  });

  it("leaves an already-normalized roster unchanged", () => {
    const regs: Reg[] = [
      ...["a", "b", "c", "d"].map((id, i) => reg(id, i, "CONFIRMED")),
      { id: "e", signedUpAt: 5, status: "ALTERNATE", alternateIndex: 1, waitlistOrder: null },
      { id: "f", signedUpAt: 6, status: "WAITLIST", alternateIndex: null, waitlistOrder: 1 },
      { id: "g", signedUpAt: 7, status: "WAITLIST", alternateIndex: null, waitlistOrder: 2 },
    ];
    expect(reconcileRoster(regs, config)).toHaveLength(0);
  });

  it("assigns indices to freshly-placed rows", () => {
    const regs = [
      ...["a", "b", "c", "d"].map((id, i) => reg(id, i, "CONFIRMED")),
      reg("e", 5, "ALTERNATE"), // index not yet set
    ];
    const e = reconcileRoster(regs, config).find((c) => c.id === "e");
    expect(e?.alternateIndex).toBe(1);
  });

  it("honors seniority by signup time", () => {
    // later-but-confirmed shouldn't leapfrog earlier players
    const regs = [
      reg("a", 100, "CONFIRMED"),
      reg("b", 50, "ALTERNATE"),
    ];
    const changes = reconcileRoster(regs, { capacity: 1, alternateSlots: 1, waitlistEnabled: true });
    // b (earlier) takes the single confirmed slot; a drops to alternate
    expect(changes.find((c) => c.id === "b")?.status).toBe("CONFIRMED");
    expect(changes.find((c) => c.id === "a")?.status).toBe("ALTERNATE");
  });
});

describe("rosterCounts", () => {
  it("reports open slots", () => {
    const regs = [reg("a", 1, "CONFIRMED"), reg("b", 2, "CONFIRMED")];
    const c = rosterCounts(regs, config);
    expect(c.confirmed).toBe(2);
    expect(c.confirmedOpen).toBe(2);
    expect(c.alternateOpen).toBe(1);
  });
});
