/**
 * Node.js boot: validates the configuration and brings the SQLite database up
 * to date. Any failure stops the process, so a misconfigured container never
 * stays up half-working.
 */
import { prepareDatabase } from "./db/bootstrap";
import { assertProductionEnv } from "./lib/env";

try {
  assertProductionEnv();
  const url = process.env.DATABASE_URL;
  // Without a database configured (dev), pages report the problem themselves.
  if (url) await prepareDatabase(url);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
