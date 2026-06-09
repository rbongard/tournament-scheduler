# Host & Admin Guide

Roles: **Member** (play), **Host** (run tournaments & seasons), **Admin**
(everything, incl. club settings, members, templates).

## First-time club setup (Admin)
Top-right menu → **Settings**:
1. **Sport** — Pickleball or Tennis; toggle whether emails carry the sport emoji.
   This also adapts scoring: pickleball templates use "**Game to** 11 (win by 2)";
   tennis templates use "**Games per set**" (6 standard / 8 pro set / 4 short) and
   accept real set finals incl. a 7-6 tiebreak. Tennis standings rank by **matches
   won** (set a template's *points per win* to 1), then game differential.
2. **Branding** — club name, logo upload (overrides the default sport logo), and
   logo size (slider with a live menu preview).
3. **Colors** — primary / secondary / accent.
4. **Timezone** — all dates/times are entered and shown in this zone.

Then:
- **Members** → invite hosts and players (assign roles per person).
- **Templates** (Admin) → reusable blueprints: format (singles 1v1 or doubles
  mixer), cycles, players, courts, scoring, alternates, reminder cadence, signup
  window.

## Groups (seasons)
Every tournament belongs to a **group** (e.g. "Summer 2026"). Under **Groups**
(host): create, rename, archive, and add **co-owners**. Stats aggregate per
group; archived groups hide from Stats by default (with a toggle). Only a group's
owner/co-owner (or an admin) can assign tournaments to it.

## Creating & running a tournament
1. **Tournaments → New** — pick a template and a group, set date/venue/courts,
   optionally make it a recurring series. It starts as a **draft**.
2. **Publish** — opens it for signups (per the template's signup window).
3. **Manage the roster** — drag players between Confirmed / Alternate / Waitlist
   (or use the buttons), reorder Confirmed (this is the rotation order), add or
   remove players. Manual placements stick (no auto-reshuffle); a freed confirmed
   spot is offered to alternates via the timed flow.
4. **Lock & generate schedule** — enabled once enough players are confirmed and
   signups have opened. Generates the matches.
5. **Enter scores** — on the tournament page, or deputize a **scorekeeper**.
6. **Complete** — when all matches are scored; publishes results and emails
   players. (Players are emailed once at lock and once at completion — host
   shuffling in between is silent.)

Removing a confirmed player from a **locked** tournament reopens the spot and the
schedule re-generates/re-locks once it's refilled.

## Sharing management
- **Co-host** a tournament to let another member manage that event.
- **Co-owner** a group to share a whole season.
- Admins can manage all tournaments, groups, templates, and members.

## Cancelling
Use **Cancel tournament** (host controls) and pick a reason — players are
emailed. Cancelled tournaments can be permanently deleted; **completed**
tournaments (with scores) cannot.

## Operations (Admin / deploy)
- **Health:** `GET /api/health`.
- **Backups & deploy:** see [README.md](../README.md) (`deploy/backup.sh`,
  `deploy/deploy.sh`).
- **Audit trail:** roster/score/lifecycle changes are recorded in the `AuditLog`
  table for accountability.
