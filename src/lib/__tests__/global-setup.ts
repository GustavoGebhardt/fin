/**
 * Global setup dos testes de integração: cria um SQLite temporário, aplica as
 * migrations do Drizzle e expõe a URL via env var. Sem Docker.
 */
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { openDb } from "../../db/open";

export async function setup() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "financeiro-test-"));
  const url = `file:${path.join(dir, "test.db")}`;
  process.env.DATABASE_URL = url;

  const db = openDb(url);
  await migrate(db, { migrationsFolder: "./drizzle" });
  db.$client.close();

  return async () => {
    rmSync(dir, { recursive: true, force: true });
  };
}
