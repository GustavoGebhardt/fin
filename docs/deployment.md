# Deployment

The app ships as a single Docker image: a Next.js standalone server that keeps its data in one
SQLite file on a volume. There are no other services.

## Build and run

```bash
docker build -t financeiro .

docker run -d --name financeiro \
  -p 3000:3000 \
  -v financeiro-data:/data \
  -e BETTER_AUTH_URL=https://finance.example.com \
  -e BETTER_AUTH_SECRET="$(openssl rand -base64 32)" \
  -e ADMIN_EMAIL=you@example.com \
  -e ADMIN_PASSWORD='a-long-password' \
  financeiro
```

Generate the secret once and keep it: changing it invalidates every session and OAuth token.

On start the container:

1. checks the configuration and refuses to start if it is missing or weak;
2. applies pending database migrations;
3. ensures the default categories and system accounts;
4. creates the first admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` if the database has no users.

Remove `ADMIN_PASSWORD` from the environment after the first start.

## Image

- Runs as the unprivileged `node` user. The database lives in `/data` (`DATABASE_URL` is preset to
  `file:/data/financeiro.db`). Mount a persistent volume there.
- Listens on port `3000`.
- Health check: `GET /api/health` returns `200` when the database answers, otherwise `503`.
  The image already declares it as a Docker `HEALTHCHECK`.
- Run a single instance: SQLite and the in-memory rate limiter assume one process.

## HTTPS

Serve the app over HTTPS in production, usually through your hosting platform or an existing reverse
proxy that terminates TLS and forwards to port 3000. `BETTER_AUTH_URL` must be the public HTTPS
address: it enables secure cookies and HSTS, and it is the base of invite links and of the MCP
endpoint. Web connectors such as Claude.ai only accept public HTTPS URLs.

The proxy should overwrite `X-Forwarded-For` with the real client address, because rate limiting
keys on it.

## Backups

Everything lives in the SQLite database in `/data`. For a consistent copy while the app is
running, use SQLite's online backup from the host:

```bash
sqlite3 /path/to/volume/financeiro.db ".backup '/backups/financeiro-$(date +%F).db'"
```

Alternatively, stop the container and copy the whole volume (`financeiro.db` plus any `-wal` /
`-shm` files). To restore, stop the container and put the backup file back as `financeiro.db`.

## Upgrades

Build or pull the new image and recreate the container with the same volume and environment.
Migrations run automatically on start.

## Account recovery

Admins can set a new password for any user under **Usuários**. If the only admin is locked out,
stop the container and run the CLI from a checkout of the repository against the same database file:

```bash
DATABASE_URL=file:/path/to/volume/financeiro.db npm run user:create -- you@example.com
```
