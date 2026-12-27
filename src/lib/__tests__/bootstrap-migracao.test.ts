/**
 * Migração 0003 em banco SQLite já existente: fixos antigos ganham defaults
 * e o vínculo com o ledger permanece.
 */
import { describe, it, expect } from "vitest";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { eq } from "drizzle-orm";

import { openDb } from "@/db/open";
import { ledgerEntries, recurringExpenses } from "@/db/schema";
import { prepareDatabase } from "@/db/bootstrap";

describe("bootstrap da migração de fixos", () => {
  it("aplica 0003 sobre um banco que já tinha recurring_expenses", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "fin-mig-"));
    const url = `file:${path.join(dir, "old.db")}`;
    const oldMigrations = path.join(dir, "drizzle-old");
    cpSync(path.join(process.cwd(), "drizzle"), oldMigrations, { recursive: true });
    rmSync(path.join(oldMigrations, "0003_flippant_kinsey_walden.sql"));
    rmSync(path.join(oldMigrations, "meta", "0003_snapshot.json"));
    const journal = JSON.parse(readFileSync(path.join(oldMigrations, "meta", "_journal.json"), "utf8")) as {
      entries: { tag: string }[];
    };
    journal.entries = journal.entries.filter((e) => !e.tag.startsWith("0003_"));
    writeFileSync(path.join(oldMigrations, "meta", "_journal.json"), JSON.stringify(journal, null, 2));

    const antigo = openDb(url);
    await migrate(antigo, { migrationsFolder: oldMigrations });
    await antigo.$client.execute({
      sql: "INSERT INTO categories (id, name, valor, tempo, archived) VALUES (?, ?, ?, ?, 0)",
      args: ["mig-folha", "Folha Mig", "necessidade", "fixo"],
    });
    await antigo.$client.execute({
      sql: "INSERT INTO accounts (id, kind, name, archived) VALUES (?, ?, ?, 0)",
      args: ["mig-conta", "corrente", "Conta Mig"],
    });
    await antigo.$client.execute({
      sql: "INSERT INTO recurring_expenses (id, description, category_id, account_id, amount_cents, active) VALUES (?, ?, ?, ?, ?, 1)",
      args: ["mig-fixo", "Aluguel antigo", "mig-folha", "mig-conta", 220000],
    });
    await antigo.$client.execute({
      sql: "INSERT INTO ledger_entries (id, occurred_on, memo, recurring_expense_id) VALUES (?, ?, ?, ?)",
      args: ["mig-entry", "2026-11-05", "Aluguel antigo (fixo)", "mig-fixo"],
    });
    antigo.$client.close();

    await prepareDatabase(url);

    const db = openDb(url);
    try {
      const [fixo] = await db.select().from(recurringExpenses).where(eq(recurringExpenses.id, "mig-fixo"));
      expect(fixo.description).toBe("Aluguel antigo");
      expect(fixo.amountCents).toBe(220000n);
      expect(fixo.amountKind).toBe("exato");
      expect(fixo.dueDay).toBeNull();
      expect(fixo.note).toBeNull();
      expect(fixo.startsAt).toBeNull();
      expect(fixo.active).toBe(true);

      const [entry] = await db.select().from(ledgerEntries).where(eq(ledgerEntries.id, "mig-entry"));
      expect(entry.recurringExpenseId).toBe("mig-fixo");
    } finally {
      db.$client.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
