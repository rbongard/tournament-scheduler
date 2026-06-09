/**
 * Roster engine (DESIGN.md §7) — pure & deterministic. Decides where a signup
 * lands (confirmed → alternate → waitlist) and re-normalizes the roster after
 * any change, surfacing promotions so callers can notify players.
 *
 * Ordering is by signup time (FIFO seniority); ties broken by id for stability.
 * Phase 2 promotes immediately on a vacancy; Phase 3 replaces immediate
 * promotion with the timed alternate-offer escalation, reusing this placement.
 */

export type RegStatus =
  | "CONFIRMED"
  | "ALTERNATE"
  | "WAITLIST"
  | "WITHDRAWN"
  | "REMOVED"
  | "NO_SHOW";

export interface Reg {
  id: string;
  signedUpAt: number; // epoch ms
  status: RegStatus;
  alternateIndex: number | null;
  waitlistOrder: number | null;
}

export interface RosterConfig {
  capacity: number;
  alternateSlots: number;
  waitlistEnabled: boolean;
}

export interface Slot {
  status: "CONFIRMED" | "ALTERNATE" | "WAITLIST";
  alternateIndex: number | null;
  waitlistOrder: number | null;
}

const ACTIVE: RegStatus[] = ["CONFIRMED", "ALTERNATE", "WAITLIST"];

export function isActive(status: RegStatus): boolean {
  return ACTIVE.includes(status);
}

export interface RosterCounts {
  confirmed: number;
  alternates: number;
  waitlist: number;
  confirmedOpen: number;
  alternateOpen: number;
}

export function rosterCounts(regs: Reg[], config: RosterConfig): RosterCounts {
  const confirmed = regs.filter((r) => r.status === "CONFIRMED").length;
  const alternates = regs.filter((r) => r.status === "ALTERNATE").length;
  const waitlist = regs.filter((r) => r.status === "WAITLIST").length;
  return {
    confirmed,
    alternates,
    waitlist,
    confirmedOpen: Math.max(0, config.capacity - confirmed),
    alternateOpen: Math.max(0, config.alternateSlots - alternates),
  };
}

/**
 * Where a brand-new signup would land given the current (already normalized)
 * roster. Returns null if there is no room (alternates full and waitlist off).
 *
 * `reservedConfirmed` is the number of empty confirmed slots that are currently
 * "held" by a pending alternate offer (Phase 3). A new signup must not jump into
 * a slot already being offered to an alternate, so those slots are excluded.
 */
export function placeNewSignup(
  regs: Reg[],
  config: RosterConfig,
  reservedConfirmed = 0,
): Slot | null {
  const c = rosterCounts(regs, config);
  const confirmedOpen = Math.max(0, c.confirmedOpen - reservedConfirmed);
  if (confirmedOpen > 0) {
    return { status: "CONFIRMED", alternateIndex: null, waitlistOrder: null };
  }
  if (c.alternateOpen > 0) {
    return {
      status: "ALTERNATE",
      alternateIndex: c.alternates + 1,
      waitlistOrder: null,
    };
  }
  if (config.waitlistEnabled) {
    return {
      status: "WAITLIST",
      alternateIndex: null,
      waitlistOrder: c.waitlist + 1,
    };
  }
  return null;
}

export interface RosterChange extends Slot {
  id: string;
  previousStatus: RegStatus;
  promoted: boolean; // moved to a better tier (e.g. ALTERNATE → CONFIRMED)
}

const TIER: Record<string, number> = { CONFIRMED: 0, ALTERNATE: 1, WAITLIST: 2 };

/**
 * Re-normalize the roster: order active registrations by seniority and assign
 * the first `capacity` as CONFIRMED, the next `alternateSlots` as ALTERNATE
 * (1-indexed), and the remainder as WAITLIST (1-indexed). Returns only the rows
 * whose placement changed, flagging promotions.
 */
export function reconcileRoster(
  regs: Reg[],
  config: RosterConfig,
): RosterChange[] {
  const active = regs
    .filter((r) => isActive(r.status))
    .sort((a, b) => a.signedUpAt - b.signedUpAt || a.id.localeCompare(b.id));

  const changes: RosterChange[] = [];
  active.forEach((r, i) => {
    let slot: Slot;
    if (i < config.capacity) {
      slot = { status: "CONFIRMED", alternateIndex: null, waitlistOrder: null };
    } else if (i < config.capacity + config.alternateSlots) {
      slot = {
        status: "ALTERNATE",
        alternateIndex: i - config.capacity + 1,
        waitlistOrder: null,
      };
    } else {
      slot = {
        status: "WAITLIST",
        alternateIndex: null,
        waitlistOrder: i - config.capacity - config.alternateSlots + 1,
      };
    }

    const changed =
      r.status !== slot.status ||
      r.alternateIndex !== slot.alternateIndex ||
      r.waitlistOrder !== slot.waitlistOrder;

    if (changed) {
      changes.push({
        id: r.id,
        ...slot,
        previousStatus: r.status,
        promoted: TIER[slot.status] < TIER[r.status],
      });
    }
  });

  return changes;
}

/**
 * Renumber the ALTERNATE and WAITLIST tiers so their indices are contiguous
 * (1-based), PRESERVING each player's current tier and relative order.
 *
 * Unlike a reconcile, this never moves anyone between tiers: tier membership is
 * set explicitly (by signup placement, a host move, or the drag board), not
 * auto-shuffled by seniority. This keeps manual host arrangements durable and is
 * consistent with confirmed vacancies — which are never auto-filled either.
 * Within a tier, current index order wins (a player with no index sorts last,
 * e.g. someone just moved into the tier), ties broken by seniority then id.
 */
export function renumberNonConfirmed(regs: Reg[]): RosterChange[] {
  const MAX = Number.MAX_SAFE_INTEGER;
  const order = (idx: number | null) => (idx == null ? MAX : idx);

  const alternates = regs
    .filter((r) => r.status === "ALTERNATE")
    .sort(
      (a, b) =>
        order(a.alternateIndex) - order(b.alternateIndex) ||
        a.signedUpAt - b.signedUpAt ||
        a.id.localeCompare(b.id),
    );
  const waitlist = regs
    .filter((r) => r.status === "WAITLIST")
    .sort(
      (a, b) =>
        order(a.waitlistOrder) - order(b.waitlistOrder) ||
        a.signedUpAt - b.signedUpAt ||
        a.id.localeCompare(b.id),
    );

  const changes: RosterChange[] = [];
  alternates.forEach((r, i) => {
    if (r.alternateIndex !== i + 1 || r.waitlistOrder !== null) {
      changes.push({
        id: r.id,
        status: "ALTERNATE",
        alternateIndex: i + 1,
        waitlistOrder: null,
        previousStatus: r.status,
        promoted: false,
      });
    }
  });
  waitlist.forEach((r, i) => {
    if (r.waitlistOrder !== i + 1 || r.alternateIndex !== null) {
      changes.push({
        id: r.id,
        status: "WAITLIST",
        alternateIndex: null,
        waitlistOrder: i + 1,
        previousStatus: r.status,
        promoted: false,
      });
    }
  });

  return changes;
}
