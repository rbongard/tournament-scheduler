# Pickleball / Tennis Tournament Scheduler

An **invite-only** web app for a racket-sports club to **schedule, run, and
score** round-robin tournaments. Members are invited, sign up for open
tournaments (with a timed alternate/waitlist system), get email notifications and
reminders, and hosts manage rosters and enter scores. Format, capacity, scoring,
and reminders are driven by reusable **templates**; tournaments are grouped into
**seasons** ("groups") that aggregate standings.

Works for **pickleball or tennis** (set per club in Settings), and supports
**doubles** (rotating-partner mixer), **fixed-partner doubles**, and **singles**
(1v1) round robins. Open source (MIT) — self-host it for any club.

> Day-to-day help is in **[docs/USER-GUIDE.md](docs/USER-GUIDE.md)** (players) and
> **[docs/ADMIN-GUIDE.md](docs/ADMIN-GUIDE.md)** (hosts & admins). Architecture is
> in **[DESIGN.md](DESIGN.md)** and **[CLAUDE.md](CLAUDE.md)**.

## Stack

Next.js (App Router, TypeScript) · PostgreSQL + Prisma · Auth.js (passwordless
magic link + Google) · Resend (transactional email) · Tailwind v4 · Docker.

Durable jobs (alternate escalation, reminders) run on a **DB-backed in-process
poller** — no external queue required.

## Sports — pickleball & tennis

One codebase, one round-robin engine. Pick the club's sport in **Settings →
Sport** and the app adapts the wording, rating scale, and **scoring**:

| | 🥒 Pickleball | 🎾 Tennis |
|---|---|---|
| A match is… | one **game** | one **set** |
| Score target | "**Game to** 11" (any target, win by 2) | "**Games per set**" — 6 standard, 8 pro set, 4 short |
| Scoring style | rally / side-out (configurable) | n/a — no-ad/Fast4 is *how you play*, not what's recorded |
| Valid finals | `11-9`, `12-10` (win by 2) | `6-4`, `7-5`, **`7-6`** (tiebreak), `8-6`, `4-3` |
| Rating scale | skill 2.0–5.0 / DUPR | NTRP 1.0–7.0 / UTR |
| Standings rank | tournament points → point differential | **matches won** → **game** differential |
| Emails | optional sport emoji in the header | same |

Everything else is shared: the circle-method schedule generation, the timed
alternate/waitlist + reminders, per-group (season) standings, imported history,
and printable score sheets. Tennis currently models **one set per match** (covers
timed / pro-set / short-set club round robins); full best-of-3 sets is on the
roadmap.

---

## 1. Local development

Prerequisites: **Node 22+** (the repo pins **node 24 LTS** via `.nvmrc`),
**pnpm 9+** (via Corepack), **Docker** (for Postgres).

```bash
nvm use                           # picks up node 24 from .nvmrc (nvm install if needed)
corepack enable                   # makes the pinned pnpm available (first time per node version)

pnpm install                      # also runs prisma generate

cp .env.example .env              # then edit:
#   AUTH_SECRET   →  npx auth secret
#   (Google / Resend keys optional locally — email is logged, not sent, without them)

pnpm db:up                        # start local Postgres (Docker)
pnpm db:push                      # apply schema
pnpm db:seed                      # create the first Admin + sample templates

pnpm dev                          # http://localhost:3000
```

Sign in at `/signin` with the seeded **ADMIN_EMAIL** (from `.env`). Without a
Resend key, the magic-link URL is printed to the dev server console — open it to
sign in.

### Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Next.js dev server |
| `pnpm build` / `pnpm start` | Production build / serve |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | ESLint |
| `pnpm test` | Vitest — pure domain engines (fast, no DB) |
| `pnpm test:integration` | DB-backed tests (escalation, roster, scoring) — needs `DATABASE_URL` |
| `pnpm db:up` / `pnpm db:down` | Start/stop local Postgres |
| `pnpm db:push` | Apply schema without a migration (dev only) |
| `pnpm db:migrate` | Create + apply a named migration |
| `pnpm db:seed` | Seed first Admin + sample templates |
| `pnpm db:studio` | Prisma Studio |

---

## 2. Configuration (environment)

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | ✅ | Postgres connection string |
| `AUTH_SECRET` | ✅ | `npx auth secret` |
| `AUTH_URL` | ✅ in prod | Public site URL, e.g. `https://schedule.yourclub.com`. **Used in every email link** — the app refuses to start in production without it |
| `EMAIL_FROM` | ✅ in prod | A verified sending address; must **not** be a `resend.dev` address in production |
| `RESEND_API_KEY` | for email | Transactional email + magic links |
| `AUTH_RESEND_KEY` | optional | Separate key for magic links; falls back to `RESEND_API_KEY` |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | optional | Enables Google sign-in |
| `ADMIN_EMAIL` | seed | First Admin created by `pnpm db:seed` |
| `TZ` | prod | Container timezone (also set the club timezone in Settings) |
| `DISABLE_SCHEDULER` | optional | `true` if an external cron drives `POST /api/jobs/tick` |

**Email setup:** verify your sending domain in Resend and set `EMAIL_FROM` to an
address on it (e.g. `Club <no-reply@mail.yourclub.com>`). Emails to reserved test
domains (`example.com`, `*.test`, …) are skipped automatically.

---

## 3. Production deployment (Docker)

The app builds to a self-contained image that runs `prisma migrate deploy` on
boot and serves on port **3000**. Postgres runs alongside it.

```bash
./deploy/deploy.sh   # first run bootstraps .env + generates secrets, then exits
# edit .env: set AUTH_URL, RESEND_API_KEY, EMAIL_FROM (see table above)
./deploy/deploy.sh   # build + start app + db
```

On the first run with no `.env`, `deploy.sh` copies `.env.example`, auto-generates
`AUTH_SECRET` + a strong `POSTGRES_PASSWORD`, and asks you to fill in the rest.
On later runs it pulls the latest code, rebuilds, restarts, and waits for the
app's health check. The same `.env` file serves dev and prod (in prod, compose
injects `DATABASE_URL` from the `POSTGRES_*` values).

> **Low-RAM servers (≤ 2 GB):** the Next.js build is memory-hungry and can OOM on
> small/shared boxes. Add swap once so the build doesn't kill the server:
> ```bash
> sudo fallocate -l 3G /swapfile && sudo chmod 600 /swapfile
> sudo mkswap /swapfile && sudo swapon /swapfile
> echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
> ```
> The build will still spike CPU for a few minutes. To avoid building on the box
> entirely, build the image on another machine and load/pull it.

### Reverse proxy — two options

**A) Host nginx (default).** The app binds to `127.0.0.1:3000`; nginx already on
the server terminates TLS and proxies to it. The site is generated from `.env`
(so it reproduces for any domain) — set `AUTH_URL` and your cert paths, then:

```bash
# in .env: AUTH_URL=https://schedule.yourclub.com
#          SSL_CERT_PATH=/etc/ssl/.../origin.pem   SSL_KEY_PATH=/etc/ssl/.../origin.key
./deploy/setup-nginx.sh          # writes the vhost, enables it, tests + reloads nginx
```

`setup-nginx.sh` derives the domain from `AUTH_URL`, proxies HTTPS →
`127.0.0.1:$APP_PORT`, works with both `sites-available` and `conf.d` layouts, and
is safe to re-run. (For a Let's Encrypt cert instead of a Cloudflare-origin one,
run `sudo certbot --nginx -d <domain>` first. A hand-editable reference vhost is in
`deploy/nginx/site.conf.example`.)

**B) nginx in Docker (optional).** No host nginx? Run it in a container:

```bash
mkdir -p deploy/nginx/certs   # put fullchain.pem + privkey.pem here
NGINX=1 ./deploy/deploy.sh    # adds the nginx service (ports 80/443)
```

Either way set `AUTH_URL=https://your-domain` in `.env`.

#### Behind Cloudflare (this deployment)

This app is run behind **Cloudflare** (proxied / orange-cloud) with a **Cloudflare
Origin Certificate** on the origin. Setup:

1. In Cloudflare → **SSL/TLS → Origin Server**, create an **Origin Certificate**
   and install the cert + key where you terminate TLS:
   - host nginx: point `ssl_certificate` / `ssl_certificate_key` at them; or
   - docker nginx: save them as `deploy/nginx/certs/fullchain.pem` and
     `privkey.pem`.
2. Set Cloudflare **SSL/TLS mode to "Full (strict)"** and enable **Always Use
   HTTPS**. (The app also sends HSTS.)
3. DNS: proxied `A`/`AAAA` (or CNAME) record for your hostname → your origin.
4. `.env`: `AUTH_URL=https://your-cloudflare-hostname`.

Notes:
- nginx already forwards `X-Forwarded-Proto`/`Host`. The real visitor IP arrives
  in the `CF-Connecting-IP` header (rate limiting here keys on email, so this
  isn't required, but it's there if you add IP rules later).
- Cloudflare's request-body limit (100 MB on Free) is well above logo uploads.
- **Cloudflare Tunnel alternative:** run `cloudflared` pointed at
  `http://localhost:3000` and skip opening ports / nginx entirely (still set
  `AUTH_URL` to the public hostname).

Other hosts can instead use Let's Encrypt (`certbot`, shown above) or any TLS
certificate — the proxy options are unchanged.

### Health, backups, updates

- **Health:** `GET /api/health` returns `200 {"status":"ok"}` when the DB is
  reachable (used by the container healthcheck).
- **Backups:** `./deploy/backup.sh` writes a gzipped `pg_dump` to `backups/`.
  Schedule nightly via cron:
  `0 3 * * * cd /srv/tournament-scheduler && ./deploy/backup.sh`.
  Restore: `gunzip -c backups/<file>.sql.gz | docker compose -f docker-compose.prod.yml exec -T db psql -U tournament_scheduler tournament_scheduler`.
- **Updating:** `./deploy/deploy.sh` (migrations apply automatically on boot).
- **Schema changes** ship as migrations — create with `pnpm db:migrate`, never
  `db push`, so the deploy can apply them.

---

## 4. First-run checklist (new club)

1. Sign in as the seeded admin → **Settings**:
   - **Sport** (pickleball/tennis) + emoji toggle
   - **Branding**: club name, logo (uploads override the default), logo size
   - **Colors**, **Timezone**
2. **Members** → invite hosts and players.
3. **Templates** (admin) → create tournament blueprints (or use the seeded ones).
4. **Groups** (host) → create a season, e.g. "Summer 2026".
5. **Tournaments → New** → schedule one in that group, publish, and you're live.

See **[docs/ADMIN-GUIDE.md](docs/ADMIN-GUIDE.md)** for the full walkthrough.

---

## 5. Where things live

```
prisma/schema.prisma     Data model + migrations
src/app/                 Next.js routes (App Router); (app)/ is the authed area
src/app/api/health       Container health probe
src/lib/auth.ts          Auth.js config + invite-only gate
src/lib/guards.ts        Server-side requireUser / requireRole / owner-scoping
src/lib/email/           Resend client + React Email templates
src/lib/jobs/            DB-backed job scheduler + handlers
src/domain/format/       Format Engine — rotations + schedule generation (pure)
src/domain/scoring/      Scoring Engine — standings + tie-breakers (pure)
deploy/                  deploy.sh, backup.sh, nginx configs
docs/                    User & admin guides; T&C / Privacy templates
```

The `src/domain/*` engines are pure and fully unit-tested — a good place to start
reading.

---

## Contributing

Issues and PRs welcome — see **[CONTRIBUTING.md](CONTRIBUTING.md)** for setup, the
pre-PR check suite, and the conventions (pure domain engines, guarded + audited
mutations, migrations for schema changes).

## License

[MIT](LICENSE) — free to use, modify, and self-host for any club or sport.
Attribution appreciated but not required. No warranty.
