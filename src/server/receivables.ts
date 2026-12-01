/**
 * A-receber e contrapartes (R9, S10): saldo de mão dupla por pessoa e
 * baixa manual (perda) do que não vai voltar.
 */
import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { accounts, counterparties, postings } from "@/db/schema";
import { ZERO, type Cents } from "@/domain/money";
import { montarBaixa } from "@/domain/entries";
import { recordEntry } from "./entries";
import { hoje } from "@/domain/dates";

/**
 * Garante a conta a-receber de uma contraparte (id `a_receber:<cp>`),
 * herdando o nome e o vínculo. Retorna o id da conta.
 */
export async function ensureReceivableAccount(
  counterpartyId: string,
): Promise<string> {
  const rows = await db
    .select()
    .from(counterparties)
    .where(eq(counterparties.id, counterpartyId));
  const cp = rows[0];
  if (!cp) throw new Error(`Contraparte inexistente: ${counterpartyId}`);

  const accountId = `a_receber:${cp.id}`;
  await db
    .insert(accounts)
    .values({
      id: accountId,
      kind: "a_receber",
      name: cp.name,
      counterpartyId: cp.id,
    })
    .onConflictDoNothing();
  return accountId;
}

/**
 * Baixa o a-receber de uma contraparte: o saldo que ela me deve vira perda
 * (despesa). Só baixa saldo positivo (que me devem). Retorna o valor baixado.
 */
export async function baixarAReceberDaContraparte(
  counterpartyId: string,
  autor?: string,
): Promise<Cents> {
  const aReceberAccountId = await ensureReceivableAccount(counterpartyId);
  await db
    .insert(accounts)
    .values({ id: "despesa:perdas", kind: "despesa", name: "Perdas (a-receber baixado)" })
    .onConflictDoNothing();

  return db.transaction(async (tx) => {
    // A transação abre com BEGIN IMMEDIATE (src/db/client.ts): duas baixas
    // simultâneas são serializadas, então ninguém lê o saldo já baixado e lança
    // a perda em dobro (deixando o a-receber negativo).
    const rows = await tx
      .select({ saldo: sql<string>`coalesce(sum(${postings.amount}), 0)` })
      .from(postings)
      .where(eq(postings.accountId, aReceberAccountId));
    const saldo = BigInt(rows[0]?.saldo ?? "0");
    if (saldo <= ZERO) return ZERO;

    await recordEntry(
      {
        occurredOn: hoje(),
        memo: "Baixa de a-receber",
        createdBy: autor,
        postings: montarBaixa({
          aReceberAccountId,
          perdaAccountId: "despesa:perdas",
          valor: saldo,
        }),
      },
      tx,
    );
    return saldo;
  });
}

/**
 * S10 — saldo de mão dupla por contraparte = saldo da conta a-receber dela.
 * Positivo: ela me deve. Negativo: eu devo a ela.
 */
export async function listCounterpartyBalances() {
  const rows = await db
    .select({
      id: counterparties.id,
      name: counterparties.name,
      saldo: sql<string>`coalesce(sum(${postings.amount}), 0)`,
    })
    .from(counterparties)
    .leftJoin(
      accounts,
      and(
        eq(accounts.counterpartyId, counterparties.id),
        eq(accounts.kind, "a_receber"),
      ),
    )
    .leftJoin(postings, eq(postings.accountId, accounts.id))
    .groupBy(counterparties.id, counterparties.name);

  return rows.map((r) => ({ ...r, saldo: BigInt(r.saldo) }));
}
