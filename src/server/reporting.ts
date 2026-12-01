/**
 * Relatórios (S3–S6, S13, R8): agregações de leitura sobre o ledger.
 * `sum` volta como string (numeric) do driver — converte para centavos bigint.
 */
import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { accounts, categories, ledgerEntries, postings } from "@/db/schema";
import type { Cents } from "@/domain/money";
import { contaNaVisao, entradaNaVisao, type ContasVisiveis } from "./visao";

/** S13 — total aportado por destino (saldo de cada conta de investimento). */
export async function totalAportadoPorDestino(contas: ContasVisiveis = null) {
  const rows = await db
    .select({
      id: accounts.id,
      name: accounts.name,
      total: sql<string>`coalesce(sum(${postings.amount}), 0)`,
    })
    .from(accounts)
    .leftJoin(postings, eq(postings.accountId, accounts.id))
    .where(and(eq(accounts.kind, "investimento"), contaNaVisao(accounts.id, contas)))
    .groupBy(accounts.id, accounts.name);
  return rows.map((r) => ({ ...r, total: BigInt(r.total) }));
}

/** S6 — gasto (líquido) por mês, pela data de ocorrência (comportamento). */
export async function gastoPorMes(contas: ContasVisiveis = null) {
  const rows = await db
    .select({
      mes: sql<string>`substr(${ledgerEntries.occurredOn}, 1, 7)`,
      total: sql<string>`coalesce(sum(${postings.amount}), 0)`,
    })
    .from(postings)
    .innerJoin(
      accounts,
      and(eq(accounts.id, postings.accountId), eq(accounts.kind, "despesa")),
    )
    .innerJoin(ledgerEntries, eq(ledgerEntries.id, postings.entryId))
    .where(entradaNaVisao(postings.entryId, contas))
    .groupBy(sql`substr(${ledgerEntries.occurredOn}, 1, 7)`)
    .orderBy(sql`substr(${ledgerEntries.occurredOn}, 1, 7)`);
  return rows.map((r) => ({ mes: r.mes, total: BigInt(r.total) }));
}

/**
 * S3/S4 — gasto por categoria. Soma os lançamentos das contas de despesa por
 * categoria. Como reembolso/rateio entra como contra-lançamento na própria conta
 * de despesa, a soma já é o gasto LÍQUIDO (R7) — a dupla face cai do ledger.
 */
export async function gastoPorCategoria(contas: ContasVisiveis = null) {
  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      valor: categories.valor,
      tempo: categories.tempo,
      total: sql<string>`coalesce(sum(${postings.amount}), 0)`,
    })
    .from(postings)
    .innerJoin(
      accounts,
      and(eq(accounts.id, postings.accountId), eq(accounts.kind, "despesa")),
    )
    .innerJoin(categories, eq(categories.id, accounts.categoryId))
    .where(entradaNaVisao(postings.entryId, contas))
    .groupBy(categories.id, categories.name, categories.valor, categories.tempo)
    .orderBy(sql`sum(${postings.amount}) desc`);

  return rows.map((r) => ({ ...r, total: BigInt(r.total) }));
}

/** R8 — IOF acumulado (saldo da conta de IOF), guardado à parte para relatório. */
export async function totalIof(contas: ContasVisiveis = null): Promise<Cents> {
  const rows = await db
    .select({ saldo: sql<string>`coalesce(sum(${postings.amount}), 0)` })
    .from(postings)
    .where(and(eq(postings.accountId, "despesa:iof"), entradaNaVisao(postings.entryId, contas)));
  return BigInt(rows[0]?.saldo ?? "0");
}
