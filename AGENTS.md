# Contributor guide

- **Next.js 16** has breaking changes from earlier versions (for example `middleware` is now
  `src/proxy.ts`). Check `node_modules/next/dist/docs/` before using an API you are unsure about.
- Read `docs/` first: [architecture](docs/architecture.md), [domain](docs/domain.md),
  [deployment](docs/deployment.md), [MCP](docs/mcp.md). Keep them accurate when behavior changes.
- Use the Portuguese domain terms from `docs/domain.md` in code, tables and UI. UI copy is pt-BR.
- Respect the invariants I1–I9 and the rules R1–R9 in `docs/domain.md`.
- Layers: `src/domain` is pure; `src/app` never imports `@/db`; every business write goes through
  `src/server` and is shared by the UI and the MCP server.
- Every Server Action starts with `verifySession()` or `verifyAdmin()` and validates input with Zod.
- Money is `bigint` cents. Never use floats for amounts.
- Deploy state lives on the orphan `production` branch and is written only by the Release workflow. Change the stack through `deploy/compose.template.yml` on `main`.
- After changing `src/db/schema.ts`, run `npm run db:generate` and commit the migration in `drizzle/`.
- Before finishing: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:integration`.
