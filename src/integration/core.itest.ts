import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { setEmailSuppressed } from "@/lib/email/resend";
import { generateAndSaveSchedule, clearSchedule } from "@/lib/schedule";
import { startEscalation, acceptOffer } from "@/lib/escalation";
import { applyNonConfirmedReconcile } from "@/lib/tournaments";
import { finalizeStandings } from "@/lib/scoring";

/**
 * DB-backed integration tests for the riskiest stateful flows. Opt-in:
 *   pnpm test:integration
 * Each test isolates its data under a unique prefix and cleans up afterwards.
 */

const PFX = "it_core_";
let templateId = "";
let tmplSinglesId = "";

async function user(id: string) {
  await prisma.user.upsert({
    where: { id: PFX + id },
    update: {},
    create: { id: PFX + id, email: `${PFX}${id}@example.com`, name: id, status: "ACTIVE" },
  });
  return PFX + id;
}

async function makeTemplate(formatType: "INDIVIDUAL_ROUND_ROBIN" | "SINGLES_ROUND_ROBIN") {
  const t = await prisma.tournamentTemplate.create({
    data: {
      name: `${PFX}${formatType}`,
      formatType,
      partnerCycles: 1,
      minPlayers: 2,
      maxPlayers: 8,
      courtCount: 4,
      capacity: 8,
      alternateSlots: 2,
      gameTo: 11,
      pointsPerWin: 2,
      tieBreakers: ["POINT_DIFF", "POINTS_FOR"],
      reminderCadence: [],
    },
  });
  return t.id;
}

async function makeTournament(tid: string, capacity: number) {
  return prisma.tournament.create({
    data: {
      templateId: tid,
      groupId: "grp_summer_2026",
      title: `${PFX}t`,
      startsAt: new Date(Date.now() + 7 * 86400000),
      status: "OPEN",
      capacity,
      alternateSlots: 2,
      courtCount: 4,
    },
  });
}

beforeAll(async () => {
  setEmailSuppressed(true);
  // Ensure a group exists to satisfy the mandatory FK.
  await prisma.group.upsert({
    where: { id: "grp_summer_2026" },
    update: {},
    create: { id: "grp_summer_2026", name: "Summer 2026" },
  });
  templateId = await makeTemplate("INDIVIDUAL_ROUND_ROBIN");
  tmplSinglesId = await makeTemplate("SINGLES_ROUND_ROBIN");
});

afterAll(async () => {
  // Clean up everything created under the prefix.
  const ts = await prisma.tournament.findMany({
    where: { title: { startsWith: PFX } },
    select: { id: true },
  });
  for (const t of ts) {
    await prisma.alternateOffer.deleteMany({ where: { tournamentId: t.id } });
    await prisma.standingSnapshot.deleteMany({ where: { tournamentId: t.id } });
    await prisma.round.deleteMany({ where: { tournamentId: t.id } });
    await prisma.registration.deleteMany({ where: { tournamentId: t.id } });
    await prisma.scheduledJob.deleteMany({
      where: { payload: { path: ["tournamentId"], equals: t.id } },
    });
    await prisma.tournament.delete({ where: { id: t.id } });
  }
  await prisma.tournamentTemplate.deleteMany({ where: { name: { startsWith: PFX } } });
  await prisma.user.deleteMany({ where: { id: { startsWith: PFX } } });
  setEmailSuppressed(false);
  await prisma.$disconnect();
});

describe("escalation: locked → remove confirmed → offer → accept → relock", () => {
  it("auto-unlocks, offers alt #1, and re-locks on accept", async () => {
    const t = await makeTournament(templateId, 4);
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) {
      const uid = await user(`esc_c${i}`);
      ids.push(uid);
      await prisma.registration.create({
        data: { tournamentId: t.id, userId: uid, status: "CONFIRMED", seed: i, confirmedAt: new Date(), signedUpAt: new Date(Date.now() + i) },
      });
    }
    const altA = await user("esc_altA");
    await prisma.registration.create({
      data: { tournamentId: t.id, userId: altA, status: "ALTERNATE", alternateIndex: 1, signedUpAt: new Date(Date.now() + 100) },
    });

    await generateAndSaveSchedule(t.id);
    await prisma.tournament.update({ where: { id: t.id }, data: { status: "LOCKED", lockedAt: new Date() } });
    expect(await prisma.round.count({ where: { tournamentId: t.id } })).toBe(3);

    // Remove a confirmed player (mirrors the host-remove locked path).
    const reg = await prisma.registration.findFirstOrThrow({ where: { tournamentId: t.id, userId: ids[0] } });
    await prisma.registration.update({ where: { id: reg.id }, data: { status: "REMOVED", alternateIndex: null, waitlistOrder: null } });
    await prisma.$transaction(async (tx) => { await applyNonConfirmedReconcile(tx, t.id); });
    await clearSchedule(t.id);
    await prisma.tournament.update({ where: { id: t.id }, data: { status: "OPEN", lockedAt: null, needsRelock: true } });
    await startEscalation(t.id);

    const offer = await prisma.alternateOffer.findFirst({ where: { tournamentId: t.id, status: "PENDING", registration: { userId: altA } } });
    expect(offer).toBeTruthy();
    expect(await prisma.round.count({ where: { tournamentId: t.id } })).toBe(0);

    const res = await acceptOffer(offer!.id, altA);
    expect(res.ok).toBe(true);

    const tt = await prisma.tournament.findUniqueOrThrow({ where: { id: t.id } });
    expect(tt.status).toBe("LOCKED");
    expect(tt.needsRelock).toBe(false);
    expect(await prisma.round.count({ where: { tournamentId: t.id } })).toBe(3);
    const altReg = await prisma.registration.findFirstOrThrow({ where: { tournamentId: t.id, userId: altA } });
    expect(altReg.status).toBe("CONFIRMED");
  });
});

describe("roster: renumber preserves explicit tiers (no seniority reshuffle)", () => {
  it("keeps a senior player on the waitlist and doesn't auto-promote", async () => {
    const t = await makeTournament(templateId, 2);
    const c0 = await user("rn_c0");
    const c1 = await user("rn_c1");
    const senior = await user("rn_senior");
    const junior = await user("rn_junior");
    await prisma.registration.create({ data: { tournamentId: t.id, userId: c0, status: "CONFIRMED", seed: 0, signedUpAt: new Date(1000) } });
    await prisma.registration.create({ data: { tournamentId: t.id, userId: c1, status: "CONFIRMED", seed: 1, signedUpAt: new Date(2000) } });
    // Host deliberately put the SENIOR (earlier) player on the waitlist.
    await prisma.registration.create({ data: { tournamentId: t.id, userId: senior, status: "WAITLIST", waitlistOrder: 1, signedUpAt: new Date(3000) } });
    await prisma.registration.create({ data: { tournamentId: t.id, userId: junior, status: "ALTERNATE", alternateIndex: 1, signedUpAt: new Date(4000) } });

    await prisma.$transaction(async (tx) => { await applyNonConfirmedReconcile(tx, t.id); });
    const s = await prisma.registration.findFirstOrThrow({ where: { tournamentId: t.id, userId: senior } });
    const j = await prisma.registration.findFirstOrThrow({ where: { tournamentId: t.id, userId: junior } });
    expect(s.status).toBe("WAITLIST");
    expect(j.status).toBe("ALTERNATE");
  });
});

describe("scoring: singles finalize snapshots per-player standings", () => {
  it("generates a 1v1 schedule, scores it, and ranks players", async () => {
    const t = await makeTournament(tmplSinglesId, 4);
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) {
      const uid = await user(`sc_${i}`);
      ids.push(uid);
      await prisma.registration.create({ data: { tournamentId: t.id, userId: uid, status: "CONFIRMED", seed: i, confirmedAt: new Date(), signedUpAt: new Date(Date.now() + i) } });
    }
    await generateAndSaveSchedule(t.id);
    await prisma.tournament.update({ where: { id: t.id }, data: { status: "LOCKED" } });

    const matches = await prisma.match.findMany({ where: { round: { tournamentId: t.id } } });
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every((m) => m.teamAPlayerIds.length === 1 && m.teamBPlayerIds.length === 1)).toBe(true);
    // Score every match: team A always wins 11–5.
    for (const m of matches) {
      await prisma.match.update({ where: { id: m.id }, data: { scoreA: 11, scoreB: 5, status: "COMPLETED" } });
    }
    await finalizeStandings(t.id);

    const snaps = await prisma.standingSnapshot.findMany({ where: { tournamentId: t.id }, orderBy: { rank: "asc" } });
    expect(snaps.length).toBe(4);
    expect(snaps[0].rank).toBe(1);
    expect(snaps.every((s) => s.userId !== null)).toBe(true);
  });
});
