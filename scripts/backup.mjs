/**
 * Consistent copy of the SQLite database into <data dir>/backups, keeping the
 * newest KEEP files. Runs inside the production image before the app starts
 * (the server has no sqlite3), so it is plain JavaScript with no build step.
 *
 *   node scripts/backup.mjs
 */
import { existsSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";

const KEEP = 7;

const url = process.env.DATABASE_URL ?? "";
if (!url.startsWith("file:")) {
  console.error("backup: DATABASE_URL must point to a SQLite file (file:...)");
  process.exit(1);
}
const dbFile = url.slice("file:".length);

if (!existsSync(dbFile)) {
  console.log(`backup: ${dbFile} does not exist yet (first deploy); nothing to back up`);
  process.exit(0);
}

const dir = path.join(path.dirname(dbFile), "backups");
mkdirSync(dir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const target = path.join(dir, `${stamp}.db`);

const db = createClient({ url });
try {
  // VACUUM INTO writes a compacted, self-contained copy that is consistent
  // even with a WAL file present.
  await db.execute({ sql: "VACUUM INTO ?", args: [target] });
} finally {
  db.close();
}
console.log(`backup: wrote ${target}`);

const old = readdirSync(dir)
  .filter((f) => f.endsWith(".db"))
  .sort()
  .slice(0, -KEEP);
for (const f of old) {
  unlinkSync(path.join(dir, f));
  console.log(`backup: removed ${f}`);
}
