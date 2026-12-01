/**
 * Prepares the database before the server accepts requests: applies pending
 * migrations, ensures default data and, on an empty install, creates the first
 * admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Idempotent; runs on every boot
 * (see `src/instrumentation.ts`) and before the CLI scripts.
 */
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";

import { hasAnyUser, upsertAdmin } from "./admin";
import { openDb } from "./open";
import { seedDefaults } from "./seed";

export async function prepareDatabase(url: string): Promise<void> {
  const db = openDb(url);
  try {
    await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    await seedDefaults(db);

    const email = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;
    if (email && password && !(await hasAnyUser(db))) {
      await upsertAdmin(db, { email, password, name: process.env.ADMIN_NAME ?? "Admin" });
      console.log(`First admin created: ${email}. You can now remove ADMIN_PASSWORD from the environment.`);
    }
  } finally {
    db.$client.close();
  }
}
