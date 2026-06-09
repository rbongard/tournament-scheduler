# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

**Phases 0–5 complete** — the core build is done (foundations; members & templates;
tournaments & signup; alternate escalation/reminders/prefs; schedule generation & print;
scoring, standings & stats). Production-readiness pass: optional **Sentry** error
tracking + `lib/logger.ts` (DSN-gated; init in `instrumentation.ts`/`instrumentation-client.ts`),
**rate limiting** (`lib/rate-limit.ts`) on sign-in + email-change, **AuditLog** writes
(`lib/audit.ts`) on lifecycle/score/roster mutations, **/api/health**, security headers +
error/not-found boundaries, prod env fail-fast (AUTH_URL + non-sandbox EMAIL_FROM in
`instrumentation.ts`), and deploy tooling (`deploy/`, host-nginx or optional nginx-in-docker,
Cloudflare notes, `backup.sh`). Formats: **singles** (`SINGLES_ROUND_ROBIN`) and **true
fixed-partner doubles** (`FIXED_PARTNER_ROUND_ROBIN` — fixed teams by seed order, 2v2 team
round robin). Branding adds **logo size** + **club-name font** (`clubNameFont`, e.g. Cinzel).
Defaults are sport-neutral (`lib/brand.ts` "Racket Club" + sport default logo). Also:
**multi-sport** (`ClubSettings.sport`
PICKLEBALL|TENNIS, set on Settings — drives email wording, the club-logo email header
replacing the old tennis-ball emoji via `getEmailBrand()`, and the profile rating scale
through `sportMeta()`: pickleball 2–5/DUPR vs tennis NTRP 1–7/UTR — `sportMeta()` also
drives **scoring labels + tennis set scoring**: for TENNIS the template's `gameTo` is the
games-per-set target and `validateScore({setMode:true})` accepts real set finals incl. the
7-6 tiebreak; standings are unchanged — rank by `points` with `pointsPerWin=1` ≈ "matches
won"); **singles** (new
`SINGLES_ROUND_ROBIN` FormatType — the engine pairs players 1v1 via the circle method
(`buildSinglesRotation`), needs ≥2 players via `formatMinPlayers()`; matches already store
player-id arrays so 1-per-side just works); **Groups/seasons** (`Group` +
`GroupManager` owner/co-owners, owner-scoped like tournaments — admins or an owner/co-owner
manage via `requireGroupManager`; every `Tournament` has a **mandatory `groupId`**; host
`/groups` page to create/rename/archive + add co-owners; tournament create/edit require a
group; **Stats is per-group** — one standings table per group with a Show-archived toggle;
archived groups hide from stats and can't take new tournaments), admin-configurable club
**timezone + branding (name/logo upload)**, host tournament **editing**, **recurring
tournaments** with series actions, permanent-delete of cancelled tournaments, and a
sectioned Tournaments/Dashboard split with effective signup-status badges.

**Pre-seeded members + imported history**: admins can create a member account
directly (status `PROVISIONAL`, blocked from sign-in) via `createMember`, attach
back-data, then `sendInvite` (→`INVITED`, reuses the invitation flow via
`inviteExistingUser`); on first sign-in the existing row is claimed + activated
(`auth.ts` signIn callback flips INVITED→ACTIVE + accepts the invite). Historical
results are entered as **imported tournaments** (`/import`, admin): a
COMPLETED+`imported` Tournament (on a hidden archived "Imported history" template)
plus one `StandingSnapshot` per player — `/stats` aggregates them automatically.
Imported tournaments are hidden from the active Tournaments/Dashboard lists and are
deletable (unlike real completed events). Members also have a public unique
`displayName` (distinct from real `name`); `lib/user.ts playerLabel()` resolves the
public label for player-facing surfaces.

The authoritative plan is **[DESIGN.md](DESIGN.md)**; keep it in sync when behavior diverges.

Phase 4–5 notes:
- `lib/schedule.ts` runs the pure Format Engine (`src/domain/format/`, canonical circle
  method, host-seedable order) and persists Round/Match rows on lock.
- `lib/scoring.ts` bridges the pure Scoring Engine (`src/domain/scoring/`): live standings
  from entered scores + template config, `canScore` guard (host/admin or scorekeeper),
  `finalizeStandings` snapshots results. `enterScore` validates via `domain/scoring/validate`.
- Lifecycle: Lock (→LOCKED, generates schedule) → first score flips →IN_PROGRESS →
  Complete (all scored → snapshot, →COMPLETED, RESULTS email). `/stats` aggregates
  StandingSnapshot across tournaments.
- Times/timezones go through `lib/club.ts` + `lib/timezone.ts`; branding via
  `getBrand()`/`<ClubLogo>` (logo stored in Postgres, served at `/api/club/logo`).

Phase 3 notes:
- **Job engine is a DB-backed queue** (`src/lib/jobs/scheduler.ts`), NOT Inngest — chosen
  for the Dockerized deployment. Due jobs are claimed with `FOR UPDATE SKIP LOCKED`
  (container-safe). An in-process poller starts from `src/instrumentation.ts`; or set
  `DISABLE_SCHEDULER=true` and POST `/api/jobs/tick` from cron. Handlers register in
  `src/lib/jobs/handlers.ts`.
- **Confirmed vacancies are NOT auto-promoted** — they go through the timed offer flow in
  `src/lib/escalation.ts` (offer next alternate → expire → next → first-come waitlist).
  `withdraw`/`hostRemovePlayer` use `applyNonConfirmedReconcile` (re-index alt/waitlist
  only) then `startEscalation`. `placeNewSignup` takes `reservedConfirmed` so new signups
  can't steal a slot held by a pending offer.
- Email is best-effort (`sendEmail` never throws); categories gated by user
  `notificationPrefs` via `parsePrefs` (critical always sends).
- Tournament status transitions go through `domain/tournaments/lifecycle.ts` — never set
  `status` ad hoc.

Prod build: `output: "standalone"`. `Dockerfile` + `docker-compose.prod.yml` run
`prisma migrate deploy` on boot (baseline migration in `prisma/migrations/0_init`). DB
schema changes now need a migration (`pnpm db:migrate`), not just `db push`.

Phase 1 conventions worth knowing:
- Authenticated pages live under the `src/app/(app)/` route group (shared nav + `requireUser`).
- Mutations are server actions co-located in `actions.ts`; they call `requireUser/Host/Admin`
  first, then `revalidatePath`.
- Pure domain logic (with tests) lives in `src/domain/*` — `time/offset.ts` (duration
  strings) and `templates/schema.ts` (zod + capacity). Validate there, not in components.
- Invitations carry name/roles; `auth.ts` `events.createUser` applies them on first sign-in.

## What we're building

An invite-only, single-club web app to schedule, run, and score pickleball tournaments.
Members are invited, sign up for open tournaments with a timed alternate/waitlist system,
get email notifications and reminders, and hosts manage rosters and enter scores.
Tournament format, capacity, scoring, and reminder cadence are all driven by reusable
**templates**.

## Planned stack (locked)

- **Next.js** (App Router, TypeScript) — UI + backend in one codebase (server actions / route handlers).
- **PostgreSQL via Prisma**.
- **Auth.js (NextAuth)** — passwordless magic link + Google; invite-only gating.
- **Resend** + React Email — transactional email.
- **DB-backed job scheduler** (in-process poller, `src/lib/jobs/`) — durable, time-delayed
  jobs (alternate escalation, reminders); no external queue. (Originally planned on Inngest;
  swapped for the Dockerized deployment.)
- **Tailwind v4** — mobile-first UI (custom primitives in `src/components/ui/`).

## Architecture notes that span files

- **Format Engine** and **Scoring Engine** are pure, deterministic, side-effect-free
  modules (no DB, no I/O). The rotation tables for 4- and 5-player mixers are hand-verified
  golden fixtures — keep them as the canonical correctness check for the engine. Test these
  exhaustively; everything else depends on their output.
- **Alternate escalation** (alt #1 → wait 1h → alt #2 → first-come waitlist) and **reminder
  cadence** are durable jobs on the DB-backed scheduler (`src/lib/jobs/`), not request-time
  logic — they must survive deploys and be idempotent against the offer/vacancy record.
  Enqueue via the `jobs` service; an external cron can drive `POST /api/jobs/tick` when the
  in-process poller is disabled (`DISABLE_SCHEDULER`).
- **Matches store player-id arrays** (not fixed team FKs) so rotating-partner and
  fixed-team formats share one schema.
- **Every roster/score mutation** must: check authorization server-side (role + ownership),
  write an `AuditLog` entry, and email affected players. Don't add a mutation path that
  skips these.
- Tournament behavior is governed by a **state machine** (DRAFT → OPEN → FULL → LOCKED →
  IN_PROGRESS → COMPLETED, plus CANCELLED). Guard transitions; don't mutate `status` ad hoc.

## Commands

Package manager is **pnpm**. Verified working in Phase 0:

```bash
pnpm install              # install deps (also runs prisma generate)
pnpm dev                  # Next.js dev server → http://localhost:3000
pnpm build && pnpm start  # production build / serve
pnpm typecheck            # tsc --noEmit
pnpm lint                 # next lint (ESLint)
pnpm test                 # vitest run (domain engines)
pnpm test:watch           # vitest watch
pnpm exec vitest run src/domain/format/engine.test.ts   # run a single test file

pnpm db:up                # start local Postgres (Docker) — requires Docker running
pnpm db:push              # apply prisma schema to the DB (dev, no migration files)
pnpm db:migrate           # create + apply a named migration
pnpm db:seed              # seed first Admin + sample templates
pnpm db:studio            # Prisma Studio
```

First-run setup: `cp .env.example .env`, set `AUTH_SECRET` (`npx auth secret`), then
`pnpm db:up && pnpm db:push && pnpm db:seed`. A local `.env` already exists (gitignored)
with the Docker DB URL and a generated `AUTH_SECRET`; Google/Resend keys are blank
(email sends are skipped, not errored, when keys are absent).
