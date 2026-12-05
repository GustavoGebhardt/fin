# Architecture

A single Next.js application: the UI, the MCP endpoint and the business logic run in one Node.js
process backed by one SQLite file.

## Layers

```
src/
  app/          Routes. Server Components read; Server Actions are thin controllers.
  mcp/          MCP server: tools, resources and prompts for agents.
  server/       Application layer: one use case per operation, shared by UI and MCP.
  domain/       Pure rules: money, ledger, billing cycles, installments, forecast. No I/O.
  ingestion/    Deterministic statement parsers (OFX/CSV).
  db/           Drizzle schema, connection, migrations bootstrap, default data.
  lib/          Auth, data access layer (DAL), environment, form helpers.
  proxy.ts      Per-request CSP nonce and optimistic session redirect.
  instrumentation.ts  Boot: configuration check and database preparation.
```

Boundaries are enforced by ESLint (`no-restricted-imports`): `src/domain` imports nothing from the
application or infrastructure, and `src/app` never touches `@/db` directly.

## Request flow

- **Reads:** Server Components call `verifySession()` from `src/lib/dal.ts`, then functions in
  `src/server`. Financial data is always rendered dynamically.
- **Writes:** every Server Action checks the session first (`verifySession` / `verifyAdmin`), validates
  input with Zod, calls a use case in `src/server/operacoes.ts` (or the module that owns the entity)
  and revalidates or redirects. Server Actions are reachable by direct POST, so the check is never
  optional.
- **Agents:** `POST /api/mcp` looks up the opaque OAuth access token (`donoDoTokenMcp` in
  `src/server/agentes.ts`), loads the token's user and builds an MCP server acting as that user. Tools call the same use cases as the UI.

All users of the instance see and edit the same household data. Admins also manage users and
invites. The "visão" (view) only filters the numbers by account holder; it is not an access control.

## Database

- SQLite through libsql, opened once per process (`src/db/open.ts`), WAL mode with
  `synchronous=NORMAL`.
- SQLite allows one writer at a time and the driver blocks the event loop while waiting for a lock,
  so all writes go through an in-process async queue. A `db.transaction` holds the queue from
  `BEGIN IMMEDIATE` to commit, and reads never wait.
- Money is stored as integer cents and read as `bigint`; it is never handled as a float.
- Migrations live in `drizzle/`. `src/db/bootstrap.ts` applies pending ones on every boot, ensures
  the default data and creates the first admin. The CLI scripts run the same bootstrap.

## Authentication

- [Better Auth](https://better-auth.com) with e-mail and password. Sessions are stored in SQLite.
- Public sign-up is disabled. The first admin comes from the environment (or `npm run user:create`).
  Everyone else uses a single-use invite link; only the SHA-256 of the invite token is stored.
- Passwords need at least 12 characters. Changing a password ends the user's other sessions.
- Rate limits per client IP, taken from `X-Forwarded-For`. The reverse proxy overwrites it; for
  direct calls Next.js fills it with the connection's address:
  - 5 sign-in attempts per minute;
  - 20 OAuth client registrations per hour;
  - 60 requests per minute for the other auth endpoints.

  The counters are kept in memory, for a single instance.

## Security headers

- `src/proxy.ts` sets a Content Security Policy with a fresh nonce per request
  (`script-src 'nonce-…' 'strict-dynamic'`). Next.js applies the nonce to its own scripts, and the
  theme script receives it from the root layout.
- HSTS and `upgrade-insecure-requests` are sent only when the reverse proxy reports
  `X-Forwarded-Proto: https`, so plain HTTP calls inside the private network keep working.
- `next.config.ts` adds `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`,
  `Cross-Origin-Opener-Policy` and `Permissions-Policy`, and disables `X-Powered-By`.

## Statement import

```
file (OFX/CSV) → deterministic parser → staging_transactions (deduplicated) → confirmation queue → ledger
```

Parsers in `src/ingestion/parsers` detect the source (Nubank checking, Nubank credit card,
Sicredi) and produce raw transactions with a stable deduplication key, so a file imported twice adds
nothing new. Agents use the same path: `importar_extrato` for files and `propor_lancamento` for single
transactions read from e-mail. Every item waits in the confirmation queue until a person approves it.

## Testing

- `npm test`: unit tests for the pure domain and the parsers.
- `npm run test:integration`: use cases against a temporary SQLite database (ledger, business
  rules, invites, multi-user views).
- CI runs lint, type checking, both test suites and the production dependency audit
  (`scripts/audit.mjs`) on every pull request and before every release. See
  [deployment](deployment.md) for the release pipeline.
