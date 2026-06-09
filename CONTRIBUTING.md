# Contributing

Thanks for your interest! This is a self-hostable, invite-only tournament
scheduler for racket-sports clubs (pickleball & tennis). Contributions —
bug reports, fixes, features, docs — are welcome.

## Getting set up

Prerequisites: **Node 24 LTS** (`.nvmrc`), **pnpm 9+** (via Corepack), **Docker**.

```bash
nvm use && corepack enable      # node 24 + pnpm
pnpm install
cp .env.example .env            # set AUTH_SECRET → npx auth secret
pnpm db:up && pnpm db:push && pnpm db:seed
pnpm dev                        # http://localhost:3000
```

Without a Resend key, the magic-link sign-in URL is printed to the dev console
(and shown at `/signin/verify`) so you can log in locally. See the
[README](README.md) for the full setup and the
[docs/](docs/) guides; architecture lives in [DESIGN.md](DESIGN.md) and
[CLAUDE.md](CLAUDE.md).

## Before you open a PR

Run the full check suite — CI/reviewers expect all of these green:

```bash
pnpm typecheck      # tsc --noEmit
pnpm lint           # ESLint
pnpm test           # vitest (pure domain engines)
pnpm build          # production build
```

- Branch off `main`; keep PRs focused and described.
- Add/adjust tests for behavior changes (see below).
- Don't commit secrets — only `.env.example` is tracked; real `.env*` is ignored.

## Conventions worth knowing

These keep the codebase consistent — please follow them:

- **Pure domain engines** (`src/domain/*`) are deterministic and side-effect-free
  (no DB, no I/O). The rotation/scoring fixtures are **hand-verified golden
  files** — treat them as the canonical correctness check and test exhaustively.
- **Mutations are server actions** co-located in `actions.ts`. Every roster /
  score / lifecycle mutation must, in order: **check authorization** server-side
  (`requireUser` / `requireHost` / `requireTournamentManager` / ownership), write
  an **`AuditLog`** entry, and (where players are affected) **email** them. Don't
  add a mutation path that skips these.
- **State machines guard transitions** — go through `domain/tournaments/lifecycle`
  for tournament status; never set `status` ad hoc.
- **Schema changes ship as migrations** (`pnpm db:migrate`), not `db push`, so
  production deploys can apply them.
- **Multi-sport**: behavior that differs by pickleball/tennis is driven by
  `sportMeta()` (labels, rating scale, scoring), not hard-coded.
- Match the surrounding code's style (the repo is opinionated and consistent);
  no need for a separate formatter step.

## Reporting bugs & security issues

- **Bugs / features:** open a GitHub issue with steps to reproduce (or a PR).
- **Security vulnerabilities:** please do **not** open a public issue. The app
  handles authentication and member data — report privately to the maintainer
  first so it can be fixed before disclosure.

## License

By contributing, you agree your contributions are licensed under the project's
[MIT License](LICENSE).
