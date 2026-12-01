/**
 * Conciliação (I3/S11): o banco é a verdade. A divergência entre o saldo
 * derivado do ledger e o saldo real vira ajuste auditável (append-only).
 */
import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { accounts, postings } from "@/db/schema";
import { ZERO, type Cents } from "@/domain/money";
import { montarAjuste } from "@/domain/entries";
import { recordEntry } from "./entries";
import { contaNaVisao, type ContasVisiveis } from "./visao";
import { hoje } from "@/domain/dates";

/** Saldo derivado (Σ lançamentos) das contas reais (corrente/investimento). */
export async function saldosReais(contas: ContasVisiveis = null) {
  const rows = await db
    .select({
      id: accounts.id,
      name: accounts.name,
      kind: accounts.kind,
      saldo: sql<string>`coalesce(sum(${postings.amount}), 0)`,
    })
    .from(accounts)
    .leftJoin(postings, eq(postings.accountId, accounts.id))
    .where(and(inArray(accounts.kind, ["corrente", "investimento"]), contaNaVisao(accounts.id, contas)))
    .groupBy(accounts.id, accounts.name, accounts.kind);
  return rows.map((r) => ({ ...r, saldo: BigInt(r.saldo) }));
}

const AJUSTE_ACCOUNT_ID = "ajuste:conciliacao";

async function ensureAjusteAccount(): Promise<string> {
  await db
    .insert(accounts)
    .values({ id: AJUSTE_ACCOUNT_ID, kind: "ajuste", name: "Ajuste / Abertura" })
    .onConflictDoNothing();
  return AJUSTE_ACCOUNT_ID;
}

/**
 * Concilia uma conta com o saldo REAL do banco (I3). Registra um lançamento de
 * ajuste do tamanho da divergência (real − derivado). A 1ª conciliação a partir
 * de zero é o saldo inicial. Retorna o delta aplicado.
 */
export async function registrarConciliacao(
  accountId: string,
  saldoReal: Cents,
  autor?: string,
): Promise<Cents> {
  const rows = await db
    .select({ saldo: sql<string>`coalesce(sum(${postings.amount}), 0)` })
    .from(postings)
    .where(eq(postings.accountId, accountId));
  const derivado = BigInt(rows[0]?.saldo ?? "0");
  const delta = saldoReal - derivado;
  if (delta === ZERO) return ZERO;

  const ajusteAccountId = await ensureAjusteAccount();
  await recordEntry({
    occurredOn: hoje(),
    memo: "Conciliação / saldo inicial",
    createdBy: autor,
    postings: montarAjuste({ contaAccountId: accountId, ajusteAccountId, delta }),
  });
  return delta;
}
