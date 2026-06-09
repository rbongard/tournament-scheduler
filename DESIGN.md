# Pickleball Scheduler — Design & Build Document

> Status: **Draft v1** · Owner: Richard Bongard · Last updated: 2026-06-05
> This is the authoritative design doc. Implementation tasks should trace back to a section here.

---

## 1. Product Summary

A web application for an invite-only pickleball club to **schedule, run, and score
pickleball tournaments and mini-tournaments**. Members are invited, sign up for open
tournaments (with an alternate/waitlist system), get email notifications and reminders,
and hosts manage rosters and enter scores. Tournament formats (round robin with rotating
partners, fixed teams, etc.), capacity, scoring, and reminder cadence are all driven by
reusable **templates**.

### Primary actors

| Role | Capabilities |
|------|--------------|
| **Member (Player)** | Accept invite, manage profile, browse open tournaments, sign up / withdraw, accept alternate offers, view schedules & their stats. |
| **Host** | Everything a member can do, plus: create/edit templates, create tournaments, lock rosters, manually add/remove/reorder players, enter scores, print layouts. |
| **Admin** | Everything a host can do, plus: invite/remove members, assign roles, club-wide settings. (Initially the first user is the Admin.) |

> **Decision:** roles are additive (`MEMBER` ⊂ `HOST` ⊂ `ADMIN`) and stored as a set on
> the user so a person can be host of some things and member elsewhere. Single club for v1.

---

## 2. Locked Decisions (from kickoff)

- **Stack:** Next.js (App Router, TypeScript) + PostgreSQL via Prisma. One codebase for UI + API (server actions / route handlers).
- **Tenancy:** Single club/group for v1. Data model leaves room for multi-tenant later (see §12).
- **Email:** Resend (transactional) with React Email templates.
- **Auth:** Passwordless **magic link** + **Google** sign-in via Auth.js (NextAuth). Invite-only: sign-in is gated to invited/known emails.

---

## 3. High-Level Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                        Next.js App                            │
│                                                               │
│  UI (React Server + Client Components, Tailwind, shadcn/ui)   │
│        │                                                      │
│  Server Actions / Route Handlers  ──►  Domain Services        │
│        │                                   │                  │
│        │                          ┌────────┴─────────┐        │
│        ▼                          ▼                  ▼        │
│   Auth.js (magic link + Google)   Format Engine   Scoring     │
│                                   (rotation gen)  Engine       │
└───────┬──────────────────────┬───────────────────────┬───────┘
        │                      │                        │
        ▼                      ▼                        ▼
   PostgreSQL (Prisma)    Inngest (durable jobs:    Resend (email)
                          reminders, alternate
                          escalation timers)
```

### Why these pieces

- **Format Engine** — pure, deterministic functions that turn a template + confirmed
  player list into rounds/matches. No DB or side effects → easy to unit test exhaustively.
- **Scoring Engine** — pure functions: match scores → standings with configurable
  tie-breakers. Also easy to test.
- **Inngest** — the alternate-escalation ("offer to alt #1, wait 1 hour, then alt #2") and
  reminder cadence ("day before", "6 hours before", repeatable) are *time-delayed,
  durable, retryable* workflows. Inngest models "wait 1 hour then continue" natively and
  survives deploys. **Fallback** if we avoid a new dependency: a `scheduled_jobs` table
  polled by a Vercel Cron route every minute. We start with Inngest; the jobs table
  abstraction (§8) keeps us portable.

### Deployment

- **App:** Vercel (or any Node host). **DB:** managed Postgres (Neon / Supabase / RDS).
- Environment via `.env`; secrets for Resend, Google OAuth, Auth.js, DB URL, Inngest keys.

---

## 4. Core Domain Concepts

### 4.1 Tournament lifecycle (state machine)

```
DRAFT ──► OPEN ──► (FULL) ──► LOCKED ──► IN_PROGRESS ──► COMPLETED
   │                            ▲                            
   └──────────── CANCELLED ◄────┘ (any pre-completion state)
```

- **DRAFT** — host is setting it up; not visible to players.
- **OPEN** — signups allowed (between `signupOpensAt` and `signupClosesAt`).
- **FULL** — capacity reached; new signups go to alternates/waitlist (still "open" logically).
- **LOCKED** — roster solidified; Format Engine generates rounds; printable layout available; no self-signups.
- **IN_PROGRESS** — scores being entered.
- **COMPLETED** — all scores in; standings final; stats published.
- **CANCELLED** — called off; everyone notified.

### 4.2 Registration status (a player's relationship to a tournament)

`CONFIRMED` · `ALTERNATE` (ordered: alt #1, #2, …) · `WAITLIST` · `WITHDRAWN` · `REMOVED` · `NO_SHOW`

Promotion order when a confirmed player leaves: **Alternate #1 → (1h) → Alternate #2 → first-come from waitlist** (see §7).

### 4.3 Skill level

Self-rated on the standard pickleball scale **2.0 – 5.0+** (0.5 steps), with an optional
**DUPR** rating field (numeric) for clubs that use it. Hosts can override/verify. Used for
display, optional balanced-team seeding, and filtering.

---

## 5. Template System

Templates are the reusable blueprint. A **TournamentTemplate** captures:

### 5.1 Format configuration

| Field | Example | Notes |
|-------|---------|-------|
| `formatType` | `INDIVIDUAL_ROUND_ROBIN` | See format catalog §6. |
| `minPlayers` / `maxPlayers` | 4 / 5 | Drives capacity & validity. |
| `courtCount` | 1 | Concurrent games; limits parallel matches. |
| `partnerCycles` | 1 | How many times each player partners every other player. `1` = short tournament; `2`+ = longer. Multiplies total rounds/games (see §6.1). |
| `gamesPerMatch` | 1 | Best-of support later. |

### 5.2 Capacity & alternates

| Field | Example |
|-------|---------|
| `capacity` | 5 (derived from format/maxPlayers, host-adjustable) |
| `alternateSlots` | 1 or 2 |
| `waitlistEnabled` | true |
| `alt2DelayMinutes` | 60 (time before alt #2 is offered) |
| `offerExpiryMinutes` | 60 (how long each alt has to accept) |

### 5.3 Scoring configuration

| Field | Example | Notes |
|-------|---------|-------|
| `gameTo` | 11 or 7 | Points to win a game. Short tournaments to 11; longer tournaments (more `partnerCycles`) typically to 7 to keep total time reasonable. |
| `winBy` | 2 | Win margin. |
| `scoringType` | `RALLY` \| `SIDE_OUT` | Pickleball variants. |
| `pointsPerWin` | 2 | Tournament standings points. |
| `pointsPerLoss` | 0 | Participation points optional. |
| `tieBreakers` | `[HEAD_TO_HEAD, POINT_DIFF, POINTS_FOR]` | Ordered. |

### 5.4 Reminder cadence

A list of reminder offsets, e.g. `[{ offset: "24h" }, { offset: "6h" }, { offset: "1h" }]`.
Each generates a scheduled email to confirmed players (and optionally alternates).
Multiple notifications supported; per-user opt-out respected.

### 5.5 Signup rules

`signupOpensOffset` (e.g. open 14 days before), `signupClosesOffset` (e.g. close 12h
before), `selfWithdrawDeadline` (e.g. no self-withdraw inside 6h → must contact host).

---

## 6. Format Catalog & The Rotation Engine

The **Format Engine** is `generateSchedule(template, confirmedPlayers) → Round[]` where
each `Round` has `Match[]` (team A, team B, court, sit-outs). Pure & deterministic.

**Partner cycles.** `template.partnerCycles` controls how many times each player partners
every other player. One *cycle* is the minimal rotation in which all partnerships occur
exactly once (e.g. 3 rounds for 4 players, 5 rounds for 5 players). The engine repeats the
base rotation `partnerCycles` times — so `cycles = 2` doubles the rounds and every
partnership happens twice. This is what dictates tournament length:

| Players | Rounds / cycle | Games per player / cycle | `cycles = 2` total rounds |
|---------|----------------|--------------------------|---------------------------|
| 4 | 3 | 3 | 6 |
| 5 | 5 | 4 | 10 |

Repeated cycles reshuffle court/order assignment so the same pairing doesn't feel
identical, but the partnership set is preserved. Longer tournaments (more cycles) typically
pair with `gameTo = 7` (§5.3) to keep total time reasonable; short ones use `gameTo = 11`.

### 6.1 Individual Round Robin — rotating partners ("Mixer")

Everyone partners everyone else; great for social play & fair stats. Precomputed rotation
tables per player count; the engine maps seat letters → actual players.

**4 players (A B C D) — 3 rounds, no byes:**

| Round | Court 1 |
|-------|---------|
| 1 | A&B vs C&D |
| 2 | A&C vs B&D |
| 3 | A&D vs B&C |

→ Each player partners each other player exactly once; 3 games each.

**5 players (A B C D E) — 5 rounds, 1 sits out each round:**

| Round | Sits | Court 1 |
|-------|------|---------|
| 1 | E | A&D vs B&C |
| 2 | D | C&E vs A&B |
| 3 | C | B&D vs A&E |
| 4 | B | A&C vs D&E |
| 5 | A | B&E vs C&D |

→ All 10 possible partnerships occur exactly once; every player plays 4 games and sits
out exactly once. This is the canonical "5-player mixer."

> For 6, 7, 8+ players the engine generates rotations via the **circle method**
> (round-robin with rotating partner pairing) and validates: (a) every pair partners
> ≈ equally, (b) byes distributed evenly, (c) ≤ `courtCount` concurrent matches. Tables
> are computed once and cached per (playerCount, courtCount). Hand-verified tables for
> N = 4,5 ship as golden fixtures for the test suite.

### 6.2 Fixed-Partner Round Robin ("Teams")

Players pre-paired into fixed teams; teams play a round robin (every team plays every
other). Standings by team. Supports pool play when team count is large.

### 6.3 Future formats (designed-for, not v1)

Single/double elimination brackets · King of the Court / ladder · Pool play → playoff
bracket · Swiss. The engine is an interface (`FormatStrategy`) so new formats slot in
without touching scheduling/scoring callers.

---

## 7. Signup, Alternates & Roster Management (the tricky part)

### 7.1 Signup

- Player opens an `OPEN` tournament with free confirmed slots → becomes `CONFIRMED`.
- If confirmed slots are full but alternate slots remain → becomes `ALTERNATE` (next index).
- If alternates full but waitlist enabled → `WAITLIST` (ordered by time).
- Every transition triggers a **confirmation email**.

### 7.2 Cancellation & promotion flow

When a `CONFIRMED` player withdraws or a host removes them:

```
Vacancy opens
   │
   ├─► Offer to Alternate #1  ──accept──► CONFIRMED  (done; notify)
   │        │ (wait offerExpiryMinutes, default 60m — no response = decline)
   │        ▼ decline/expire
   ├─► Offer to Alternate #2  ──accept──► CONFIRMED
   │        │ (alt #2 becomes eligible after alt2DelayMinutes from vacancy, default 60m)
   │        ▼ decline/expire
   └─► Open to WAITLIST first-come-first-serve (email blast "spot open, claim it")
            └─ first to click claim → CONFIRMED; others see "filled."
```

- Each step is an **Inngest durable function**: send offer email → `sleep(expiry)` →
  re-check state → escalate. Survives deploys; idempotent via the vacancy/offer record.
- Edge cases handled: player re-joins before timer fires (cancel timer); tournament gets
  LOCKED mid-flow (host decides); multiple vacancies at once (FIFO queue of offers);
  alternate withdraws while holding an offer.

### 7.3 Host roster controls

- Manually **add** a player (even past capacity — host override, logged).
- Manually **remove** a player (triggers promotion flow + notification).
- **Reorder** alternates / waitlist.
- **Swap** players between confirmed/alternate.
- **Lock** roster → moves to `LOCKED`, generates rounds, opens printable layout.
- Every roster mutation writes an **AuditLog** entry and emails the affected player(s).

### 7.4 Notifications on entry/exit

Any time a player enters or exits a scheduled tournament (self or host-driven), they get
an email. Covered events: signup confirmed, moved to alternate/waitlist, promoted to
confirmed, withdrawn, removed by host, alternate offer received, offer expired,
tournament locked (final roster), tournament cancelled.

---

## 8. Scheduled Jobs & Email

### 8.1 Job types

| Job | Trigger | Action |
|-----|---------|--------|
| Reminder | Per template cadence, scheduled at lock/signup time | Email confirmed players (+ optional alternates). |
| Alternate offer expiry | `offerExpiryMinutes` after offer sent | Escalate per §7.2. |
| Alt #2 eligibility | `alt2DelayMinutes` after vacancy | Make alt #2 offerable. |
| Signup open/close | `signupOpensAt` / `signupClosesAt` | Flip tournament state; notify. |

### 8.2 Email catalog (Resend + React Email)

Invitation · Signup confirmation · Alternate-offer (with accept link) · Promotion-to-confirmed ·
Withdrawal/removal · Reminder(s) · Roster-locked summary · Tournament cancelled ·
Results-published. All emails: club branding, deep link, and unsubscribe/notification
preferences link. Every send is recorded in `EmailLog` for audit/debugging.

### 8.3 Engine — DB-backed scheduler (revised)

**Decision (Phase 3):** the durable engine is a **self-contained Postgres-backed job
queue**, not Inngest. The deployment target is a **Docker container**, so a self-hosted
queue with no external SaaS dependency is the right fit and is fully testable locally.

- Jobs live in `ScheduledJob`. Due jobs are claimed atomically with
  `SELECT … FOR UPDATE SKIP LOCKED`, so running the poller in every app replica (or a
  dedicated worker) never double-processes — container-safe.
- An **in-process poller** (started from `instrumentation.ts`) drains due jobs every ~20s.
  Disable with `DISABLE_SCHEDULER=true` and drive `POST /api/jobs/tick` from an external
  cron instead (auth: `JOBS_SECRET` or an ADMIN session).
- Handlers: `alternate.offer.expire` (escalation) and `reminder.send`.
- The Inngest scaffolding remains as an optional alternative; nothing depends on it.

Escalation simplifications (v1): at most one pending alternate offer at a time; once
alternates are exhausted, a first-come broadcast goes to all waitlisters; a player who
declines/expires is not re-offered for the same tournament. `offerExpiryMinutes` is the
per-offer hold; `alt2DelayMinutes` is folded into it for now.

---

## 9. Scoring, Standings & Stats

- **Match score entry:** host (or designated scorekeeper) enters per-game scores
  (`scoreA`, `scoreB`), validated against `gameTo`/`winBy`.
- **Standings computation** (pure function): tally `pointsPerWin`/`pointsPerLoss`, wins,
  losses, points-for, points-against, point-differential; rank with configured
  tie-breakers → 1st…Nth.
- **Stats (per player, cross-tournament):** games played, win %, avg point differential,
  partners played with, finishes (podiums), trend over time.
- Standings recompute on every score edit; `COMPLETED` snapshots final standings.
- **Tennis scoring:** Tier 1 (single set per match) is live; full best-of-3 sets +
  %-sets/%-games tiebreakers are scoped in **§15 (Roadmap — Tennis Tier 2)**.

---

## 10. Printable Tournament Layout

- Server-rendered, print-optimized page (`@media print` / clean PDF) showing: title, date,
  venue, court assignments, full round-by-round who-plays-whom, sit-outs, and blank score
  lines for paper scorekeeping.
- Also a **score-card** view per court. Export to PDF (print dialog initially; optional
  server-side PDF later).

---

## 11. Data Model (Prisma sketch)

```
User            id, name, email(unique), skillLevel, duprRating?, roles[], status,
                notificationPrefs, createdAt
Invitation      id, email, token, invitedById, status, expiresAt, acceptedAt
Account/Session/VerificationToken   // Auth.js standard tables

TournamentTemplate  id, name, formatType, partnerCycles, minPlayers,
                    maxPlayers, courtCount, capacity, alternateSlots, waitlistEnabled,
                    alt2DelayMinutes, offerExpiryMinutes, gameTo, winBy, scoringType,
                    pointsPerWin, pointsPerLoss, tieBreakers[], reminderCadence(json),
                    signupOpensOffset, signupClosesOffset, selfWithdrawDeadline, createdById

Tournament      id, templateId, title, startsAt, venue, courtCount, status,
                signupOpensAt, signupClosesAt, capacity, alternateSlots, createdById,
                lockedAt, completedAt
TournamentHost  tournamentId, userId            // many hosts per tournament

Registration    id, tournamentId, userId, status, alternateIndex?, waitlistOrder?,
                signedUpAt, confirmedAt, leftAt, createdBy(self|host)
AlternateOffer  id, tournamentId, registrationId, offeredAt, expiresAt, status

Round           id, tournamentId, roundNumber
Match           id, roundId, court, teamAPlayerIds[], teamBPlayerIds[], sittingOutIds[],
                scoreA?, scoreB?, status
StandingSnapshot id, tournamentId, userId/teamRef, points, wins, losses, pf, pa, rank
                 // materialized on COMPLETED; live standings computed on the fly otherwise

EmailLog        id, userId, type, tournamentId?, sentAt, providerId, status
AuditLog        id, actorId, entity, entityId, action, before(json), after(json), at
ScheduledJob    id, type, runAt, payload(json), status   // fallback/observability
```

> Player-vs-team modeling: matches store player-id arrays so both rotating-partner
> (individual) and fixed-team formats use one table. Team identity for fixed formats is
> derived from a `Team` join (added with §6.2).

---

## 12. Non-Functional & Forward-Looking

- **Mobile-first** — players live on phones; signup/withdraw/alternate-accept must be
  one-tap. PWA-installable later.
- **Time zones** — store UTC; render in club's local TZ (configurable). Reminders computed
  from `startsAt` in club TZ.
- **Calendar** — per-user **iCal feed** + "Add to Google Calendar" links so tournaments
  land in personal calendars.
- **Auditability** — every roster/score mutation logged; who-changed-what visible to hosts.
- **Authorization** — server-side checks on every mutation (never trust the client);
  role + ownership gates.
- **Multi-tenant path** — introduce a `Club` (org) entity and scope all rows by `clubId`;
  v1 hardcodes a single club row so the migration is additive.

### My additional recommendations (your call — see Open Questions)

1. **Check-in / no-show tracking** on tournament day → fairness for repeat no-shows.
2. **Balanced-team auto-seed** option using skill/DUPR for fixed-team formats.
3. **Standby "notify me if a spot opens"** even for non-signed-up members.
4. **Per-tournament fee/RSVP** (optional, payments out of scope for v1).
5. **Public results/leaderboard** page (read-only) for club morale.
6. **Recurring tournaments** (e.g., "every Tuesday 6pm") generated from a template.
7. **Venue/court management** so multiple concurrent tournaments don't double-book courts.

---

## 13. Build Plan (phased)

### Phase 0 — Foundations
Scaffold Next.js + TS + Tailwind + shadcn/ui; Prisma + Postgres; Auth.js magic-link +
Google; invite-only gate; base layout, roles, seed first Admin. **Resend** wired with one
test email. CI + lint + test runner.

### Phase 1 — Members & Templates
Invitations (create/accept), member profiles & skill level, admin member management.
Template CRUD (format, capacity, alternates, scoring, reminders, signup rules).

### Phase 2 — Tournaments & Signup
Create tournament from template; lifecycle states; player browse + signup; confirmation
emails; capacity → alternates → waitlist. Host roster view.

### Phase 3 — Alternates & Reminders (Inngest)
Durable alternate-escalation (alt#1 → 1h → alt#2 → first-come); reminder cadence jobs;
full email catalog; notification preferences; entry/exit emails.

### Phase 4 — Schedule Generation & Print
Format Engine (4/5-player mixer golden tests + general circle-method); lock → generate
rounds; printable layout + score cards.

### Phase 5 — Scoring & Stats
Score entry & validation; standings with tie-breakers; per-player cross-tournament stats;
results-published email; final snapshot on COMPLETED.

### Phase 6 — Polish & Forward items
iCal feeds, check-in/no-show, public leaderboard, recurring tournaments, PWA, and selected
items from §12 recommendations.

---

## 14. Resolved Decisions & Remaining Questions

### Resolved (2026-06-05)

1. **Reminders to alternates?** → **Confirmed players only.** Alternates receive
   alternate-offer emails when a spot opens, not the day-before/6h reminders.
2. **Skill scale** → **Self-rating 2.0–5.0 (0.5 steps) + optional DUPR number.**
3. **Scorekeeping** → **Host + host-designated scorekeepers.** A host can deputize specific
   players to enter their court's scores; design for a `scorekeeper` grant per tournament.
4. **Venue** → **Per-tournament.** Each tournament specifies its own address/venue and court
   count (overriding the template default). Add `venue`/`address` fields on `Tournament`.

### Still open

5. **Self-withdraw cutoff** — hard deadline after which players must contact a host to
   withdraw (to protect locked schedules)? Suggested default: 6h before (`selfWithdrawDeadline`).
6. **First-come claim** for the final open spot — true race (first click wins) or a short
   "claim window" email to all remaining waitlisters? (Default assumed: true first-click-wins.)
7. Which of the **§12 recommendations** are in-scope for v1 vs later?

---

*Next step:* confirm the two remaining questions (5–6) and v1 scope (7), then begin
**Phase 0** scaffolding.

---

## 15. Roadmap — Tennis "full sets" (Tier 2)

**Status: not started — deferred until a club needs best-of-3.** Tracked here so it's
ready to pick up. Grounded in a verified research pass (USTA/LTA primary sources; see
References below).

### Context — what's already done (Tier 1, shipped 2026-06)
A tennis club already works for **one set per match** (covers timed / pro-set / short-set
social round robins). Driven entirely by the club `sport = TENNIS` setting via
`sportMeta()`:
- Template `gameTo` is the **games-per-set** target (6 standard / 8 pro / 4 short); the
  rally/side-out field is hidden.
- `validateScore({ setMode: true })` accepts real set finals incl. the **7-6 tiebreak**
  (lenient: winner reaches the target and is ahead).
- Standings are unchanged — rank by `points` with `pointsPerWin = 1` ≈ **matches won**,
  tiebroken by game differential / games-for; column labels are sport-aware.

Tier 1 does **not** model best-of-3 sets, percentage-of-sets/games tiebreakers, or the
USTA Flex-League points system. That is Tier 2.

### Goal
Let a tennis club run **best-of-3 (or best-of-5 / single) set** matches: enter a match as
an ordered list of set scores, derive the match winner from sets won, and rank standings
by **matches won → % sets won → % games won** (USTA Order of Finish), with a configurable
tiebreaker order (USTA leads with head-to-head; LTA leads with win count).

### Scope & tasks (≈ 6–8 files + 1 migration; engine + score-entry UI are the bulk)

1. **Schema + migration** *(S)* — store a hierarchical match score. Simplest:
   `Match.sets Json` = ordered `[{ a, b }, …]` (+ optional `tiebreak`), keeping
   `scoreA/scoreB` as a derived **sets-won** tally for back-compat and existing single-game
   readers. Add template config: `setsToWin` (1 / 2 / 3 → best-of-1/3/5) and `noAd` (bool,
   informational). `gameTo` stays the per-set games target; `tiebreakAt` + `tiebreakTo`
   optional.

2. **Scoring engine** *(L — the real work, test-heavy)*:
   - `domain/scoring/match.ts` (new): given a template + a list of set scores, validate the
     match (best-of-N, a player must win `setsToWin` sets) and return the winner + per-side
     `setsWon`, `gamesWon`, `gamesPlayed`.
   - Extend `ScoringConfig`/`Standing` with `matchesWon`, `setsWon/setsPlayed`,
     `gamesWon/gamesPlayed`; rank primarily by **matches won**.
   - Add `SETS_WON_PCT` and `GAMES_WON_PCT` to the `TieBreaker` union (percentages, *not*
     raw counts/diffs — USTA uses % so unequal match counts normalize).
   - **Fix `headToHead()`**: today it uses net point differential between two players; USTA
     head-to-head = **match win/loss record**, and applies cleanly only to **two-way** ties
     (or when one player beat all others in a 3+ tie). Implement that rule.
   - Keep `tieBreakers` an ordered, configurable list so a club can mirror USTA
     (head-to-head first) or LTA (wins-count first).
   - Optionally support the **USTA Flex-League points** scheme (3 for a win; 1 + 1-per-set
     for a loss) as a selectable standings preset — make `pointsPerWin/Loss` + a per-set-won
     bonus configurable.

3. **Score-entry UI** *(M)* — `MatchScores` goes from one `(a, b)` box to a small repeater
   of 1–`setsToWin*2-1` set rows (+ optional tiebreak score). Validate via the new
   `match.ts`. `enterScore` accepts the set array.

4. **Standings display + snapshots** *(M)* — surface sets/games columns where useful;
   `StandingSnapshot` needs extra fields (`setsWon/Played`, `gamesWon/Played`) so completed
   **and imported** tennis events carry the right data into `/stats` (today it stores
   `points/wins/losses/pointsFor/Against`). `finalizeStandings` + the imported-tournament
   writer populate them.

5. **Imported-history form** *(S)* — let `/import` take set scores (or directly the
   matches/sets/games tallies) for tennis back-data.

### Tiebreaker semantics (verified)
- **USTA tournaments:** rank by **most matches won**; ties → (1) head-to-head [two-way
  only], (2) highest **% of sets won**, (3) head-to-head among remaining, (4) highest **% of
  games won**, … random draw as final fallback.
- **LTA:** (a) most wins, (b) head-to-head [two-way], (c) % sets won, (d) % games won, (e)
  draw by lot. → **order differs by body, so keep it configurable.**
- **USTA Flex Leagues** (distinct from tournaments) use a **points** system, not matches-won.

### Test plan
Follow the existing golden-fixture discipline (`domain/scoring/*.test.ts`): hand-verified
best-of-3 matches (2-0, 2-1, incl. a 7-6 set and a match tiebreak), a round-robin standings
fixture exercising matches-won → %-sets → %-games, two-way vs three-way head-to-head, and
the Flex-League points variant if implemented.

### Open questions (decide at pickup)
- Default standings preset: USTA **tournament** (matches-won) vs **Flex-League** (points) —
  or expose both as a per-template/group preset?
- Doubles: does fixed-partner `FIXED_PARTNER_ROUND_ROBIN` + the player-id-array match schema
  already carry per-set scores cleanly for team standings?
- Timed round robins: which section's resolution (PNW "most games, then sudden-death point"
  vs Middle States "play through the timer") is the default, and is "match tiebreak counts
  as a set/game" configurable?

### References (verified)
- USTA tennis scoring rules · USTA Round-Robin "Order of Finish" · USTA Flex/Round-Robin
  format · LTA round-robin rules · USTA (PNW) timed-match procedures. (Full URLs in the
  research note / commit history for the Tier 1 work.)
