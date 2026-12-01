# Financeiro

Self-hosted household finance app. It tracks what actually happened and forecasts cash flow:
a double-entry ledger with exact cents, credit card bills derived from each card's billing cycle,
installments, reimbursements, bank reconciliation and a single headline number, **"livre de
verdade"**: money in checking accounts minus open card bills minus future installments.

Everything can be operated from the web UI (phone and desktop) or by AI agents over
[MCP](https://modelcontextprotocol.io), authorized with OAuth.

The interface is in Brazilian Portuguese and amounts are in BRL.

## Features

- Expenses (split, reimbursable, installments, IOF, projects), income, investments and card payments
- Credit card bills grouped by real closing/due dates, with paid/open status
- Monthly forecast with recurring expenses, spending reports and month-over-month evolution
- Statement import (Nubank OFX/CSV, Sicredi OFX) through a confirmation queue — nothing reaches
  the balances without review
- Reconciliation against the real bank balance
- Multiple users by invitation, with an optional per-holder view of the numbers
- MCP server for agents (Claude and other MCP clients) with OAuth 2.1, PKCE and explicit consent

## Tech stack

Next.js 16 (App Router, Server Actions) · React 19 · TypeScript · SQLite (libsql) + Drizzle ORM ·
Better Auth · Tailwind CSS 4 + Radix UI · Zod · Vitest.

## Getting started

Requirements: Node.js 24+.

```bash
cp .env.example .env        # set BETTER_AUTH_SECRET, ADMIN_EMAIL and ADMIN_PASSWORD
npm ci
npm run dev                 # http://localhost:3000
```

On start the server applies migrations, seeds the default categories and, while there are no users,
creates the first admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Other people join through invite links
generated in **Usuários**.

Optional sample data for development: `npm run db:demo` (credentials are listed at the top of
`scripts/popular-demo.ts`).

## Configuration

| Variable | Required | Description |
|---|---|---|
| `BETTER_AUTH_SECRET` | yes | Signing secret, 32+ characters (`openssl rand -base64 32`). |
| `BETTER_AUTH_URL` | yes (production) | Public URL of the app. Base for invite links and the MCP endpoint. |
| `DATABASE_URL` | yes | SQLite file, e.g. `file:./data/financeiro.db`. Preset in the Docker image. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | first start | First admin, created only while the database has no users. |
| `LOGO_DEV_PUBLISHABLE_KEY` | no | [logo.dev](https://logo.dev) publishable key for merchant logos. |

The server refuses to start in production with a missing or weak configuration.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` / `build` / `start` | Development server, production build, production server |
| `npm run lint` / `typecheck` | ESLint (including layer boundaries) and TypeScript |
| `npm test` | Unit tests (domain rules and statement parsers) |
| `npm run test:integration` | Integration tests against a temporary SQLite database |
| `npm run db:generate` | Generate a migration after changing `src/db/schema.ts` |
| `npm run user:create -- <email> [name]` | Create an admin or reset a user's password |
| `npm run db:demo` / `db:reset -- --sim` | Load sample data / delete all transactions (development only) |

## Deployment

Production follows the standard for self-built apps on the VPS: one arm64 image, pull-based GitOps,
and deploy state kept apart from code.

| Piece | Standard |
|---|---|
| Image | `linux/arm64` (Oracle Ampere), private GHCR, tagged `sha-<commit>`, with a provenance attestation. |
| Recipe | `deploy/compose.template.yml` and `deploy/doco-cd.yml` on `main`. They change through normal pull requests. |
| Deploy state | Orphan branch `production` containing only `.doco-cd.yml` and `deploy/compose.yml`, pinned to an image digest. It never receives merges. |
| Promotion | After the owner approves the `production` environment, the Release workflow renders the template with the approved digest and commits `deploy: <short sha>` to `production`. That commit is the deploy. |
| Server | Doco-CD polls only `production` and runs the stack: `backup` first, then `financas`, both non-root, read-only, with `cap_drop: ALL` and `no-new-privileges`. No published ports; nginx on the `proxy` network in front. |
| Secrets | Only on the server, in `/home/ubuntu/apps/financas/.env` (chmod 600). See `.env.example`. |
| Repository | Actions pinned to commit SHAs and updated weekly by Dependabot, minimal permissions per job, `main` protected (pull request + `verify`), `production` writable only by the workflow's deploy key, 2FA for the owner. |
| Tokens | GHCR: classic token with only `read:packages` and an expiry. Doco-CD: read-only repository token. Both are created directly on the server. |

Server layout, GitHub settings and backup details: [docs/deployment.md](docs/deployment.md).

### Rollback

> **The Rollback workflow only rolls back the image.** Migrations run when the app starts and only
> move forward, so the database is restored by hand on the server, with the app stopped, **before**
> the revert. The workflow refuses to run until you confirm this.
>
> **Data loss:** restoring the backup discards everything written after the reverted deploy
> started (entries, imports, users). Note what must be re-entered before you start.

1. **Stop the app** on the server, so nothing is written during the swap:

   ```bash
   docker stop financas
   ```

2. **Restore the database** from the backup taken just before the bad deploy. That deploy's
   `backup` service wrote it right before the new version started, so it is the newest file in the
   folder:

   ```bash
   cd /home/ubuntu/apps/financas/data
   ls -1 backups/
   sudo install -o 1000 -g 1000 -m 600 backups/<timestamp>.db financeiro.db
   sudo rm -f financeiro.db-wal financeiro.db-shm
   ```

3. **Revert the image**: in GitHub, run **Actions → Rollback** from `main` with:
   - the short SHA of the current `production` commit;
   - the "app stopped and database restored" box checked.

   Then approve it in the `production` environment. The workflow reverts the latest `production`
   commit, and within about 5 minutes Doco-CD starts the previous version. The `backup` service runs
   first and saves the restored database; that is expected.

If the reverted release changed no migrations, skip steps 1 and 2: the previous image runs on the
current database and nothing is lost. Still check the box when running the workflow.

## Documentation

- [Architecture](docs/architecture.md): layers, data access, database, security
- [Domain](docs/domain.md): accounting model, rules and invariants
- [Deployment](docs/deployment.md): release pipeline, server and GitHub setup, backups
- [Agents (MCP)](docs/mcp.md): connecting agents, authorization, available tools
