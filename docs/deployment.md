# Deployment

Production follows the VPS standard described in the [README](../README.md#deployment): an arm64
image on GHCR, a Compose stack rendered onto the orphan `production` branch, and Doco-CD on the
server pulling that branch. This page covers the details of each piece.

## Files

| File | Purpose |
|---|---|
| `Dockerfile` | Standalone Next.js image. Non-root (uid 1000), port 3000, `GET /api/health`. |
| `deploy/compose.template.yml` | Stack recipe. `__IMAGE__` is replaced with the approved digest. |
| `deploy/doco-cd.yml` | Doco-CD settings, published as `.doco-cd.yml` on `production`. |
| `.github/workflows/ci.yml` | Lint, types, tests and dependency audit on every pull request. |
| `.github/workflows/release.yml` | Verify, build, attest and promote on every push to `main`. |
| `.github/workflows/rollback.yml` | Reverts the latest commit of `production` (image only). |
| `.github/dependabot.yml` | Weekly pull requests for new versions and security fixes of the pinned actions. |
| `scripts/backup.mjs` | Database backup, run by the `backup` service before the app starts. |
| `scripts/audit.mjs` | `npm audit` gate with documented, temporary exceptions. |

## Release pipeline

1. **verify**: lint, type check, unit and integration tests, dependency audit.
2. **build** (`ubuntu-24.04-arm`): builds a `linux/arm64` image, pushes it to GHCR as
   `ghcr.io/<owner>/<repo>:sha-<commit>` and pushes a build provenance attestation to the registry.
3. **promote** (environment `production`):
   - waits for the owner's approval;
   - checks the attestation with `gh attestation verify`;
   - renders the template with the image digest and commits `.doco-cd.yml` + `deploy/compose.yml`
     to `production` as `deploy: <short sha>`.

All actions are pinned to commit SHAs. Every job declares its own minimal permissions, on a default
of none. The promotion pushes with `DEPLOY_KEY`, so the job itself keeps `contents: read`.

## Stack

- **`backup`**: same image and hardening, no network. It writes `VACUUM INTO
  /data/backups/<timestamp>.db`, keeps the 7 newest copies and skips when there is no database yet.
- **`financas`**: starts only after the backup succeeds (`service_completed_successfully`).
  - Runs as uid 1000 on a read-only filesystem (tmpfs for `/tmp` and the Next.js cache), with
    `cap_drop: ALL`, `no-new-privileges` and a 512 MB memory limit.
  - Joins the external `proxy` network and publishes no ports.
  - On start it validates the configuration, applies migrations and creates the first admin. If
    any of that fails, the process exits.
- Logs go to stdout.

### Requests through nginx and direct calls

nginx terminates TLS, accepts only the private network and forwards to `financas:3000` with:

```nginx
proxy_set_header Host              $host;
proxy_set_header X-Forwarded-For   $remote_addr;   # overwrite, never append
proxy_set_header X-Real-IP         $remote_addr;
proxy_set_header X-Forwarded-Proto https;
```

Other containers on the `proxy` network can also reach `http://financas:3000` directly, for example
an agent calling the MCP endpoint. The app therefore treats the headers as hints, not guarantees:

- **Rate limiting** uses `X-Forwarded-For`. When it is missing, Next.js fills it with the
  connection's address, so direct callers are limited by their own container IP.
- **HSTS and `upgrade-insecure-requests`** are sent only when `X-Forwarded-Proto` is `https`. Plain
  HTTP calls inside the network keep working.
- Session cookies are `Secure` because `BETTER_AUTH_URL` is HTTPS. Agents authenticate with bearer
  tokens, not cookies.

## Server

```
/home/ubuntu/apps/financas/
  .env     chmod 600. Variables listed in .env.example.
  data/    owned by uid 1000 (sudo chown -R 1000:1000 data): financeiro.db and backups/
```

- `BETTER_AUTH_URL` is the app's HTTPS address on the private network. Generate
  `BETTER_AUTH_SECRET` once (`openssl rand -base64 32`) and keep it: changing it ends every session and
  agent token.
- Remove `ADMIN_PASSWORD` after the first start.
- Doco-CD polls only the `production` branch. Mount `/home/ubuntu/apps/financas` into the Doco-CD
  container at the same path, because Doco-CD reads `env_file` itself.

## GitHub settings

1. **Environment `production`**:
   - required reviewer: the owner;
   - deployment branches: `main` only;
   - secret `DEPLOY_KEY`: the private half of a deploy key with write access, created only for this.
     It exists only as a secret of this environment, so only the Release and Rollback jobs can use
     it, after approval and only from `main`.
2. **Ruleset on `production`**:
   - restrict updates, restrict deletions and block force pushes;
   - bypass: deploy keys only.

   `GITHUB_TOKEN` cannot be exempted from rulesets, so the deploy key held by the environment is the
   only writer, and it is used only by the Release and Rollback workflows after approval.
3. **Ruleset on `main`**: require a pull request and the `verify` check, block force pushes and
   deletion, and allow no bypass.
4. **Packages**: the GHCR package stays private. Allow GitHub Actions to create packages.
5. **Account**: two-factor authentication (passkey) for the owner, who controls what runs on the
   server.

## Backups

A backup runs automatically before every deploy. For an ad-hoc copy, using the running image:

```bash
docker run --rm --network none --user 1000:1000 \
  -v /home/ubuntu/apps/financas/data:/data \
  "$(docker inspect --format '{{.Config.Image}}' financas)" node scripts/backup.mjs
```

Copy `data/backups/` off the server regularly. Backups on the same disk do not survive losing the
server.

## Account recovery

Admins can set a new password for any user under **Usuários**. If the only admin is locked out,
stop the app and run the CLI from a checkout of the repository against a copy of the database:

```bash
DATABASE_URL=file:/path/to/financeiro.db npm run user:create -- you@example.com
```

## Running the image elsewhere

```bash
docker run -p 3000:3000 -v financeiro-data:/data --env-file .env <image>
```

`DATABASE_URL` is preset to `file:/data/financeiro.db`. Run a single instance, because SQLite and the
in-memory rate limiter assume one process.
