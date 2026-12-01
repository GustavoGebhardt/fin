/**
 * Fatura/ciclo de cartão (R1, S7–S9): leituras que alimentam a derivação de
 * faturas (a fatura em si é derivada no domínio a partir das compras + ciclo).
 */
import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { accounts, ledgerEntries, postings } from "@/db/schema";
import { agruparEmFaturas, aplicarPagamentos, type CompraCredito } from "@/domain/billing";
import { hoje } from "@/domain/dates";
import { ZERO } from "@/domain/money";
import { contaNaVisao, type ContasVisiveis } from "./visao";

/**
 * Compras no crédito (R1): lançamentos de cartão que AUMENTAM a dívida
 * (amount < 0 na convenção débito-positivo). Pagamentos (amount > 0) ficam fora.
 * Traz o ciclo do cartão e a data da compra para derivar a fatura.
 */
export async function comprasNoCredito(contas: ContasVisiveis = null) {
  return db
    .select({
      cardId: accounts.id,
      cardName: accounts.name,
      closingDay: accounts.cardClosingDay,
      dueDay: accounts.cardDueDay,
      occurredOn: ledgerEntries.occurredOn,
      memo: ledgerEntries.memo,
      amount: postings.amount,
    })
    .from(postings)
    .innerJoin(
      accounts,
      and(eq(accounts.id, postings.accountId), eq(accounts.kind, "cartao")),
    )
    .innerJoin(ledgerEntries, eq(ledgerEntries.id, postings.entryId))
    .where(and(sql`${postings.amount} < 0`, contaNaVisao(accounts.id, contas)));
}

/** Total já pago em cada cartão (lançamentos de cartão com amount > 0). */
export async function pagamentoPorCartao(contas: ContasVisiveis = null) {
  const rows = await db
    .select({
      cardId: accounts.id,
      total: sql<string>`coalesce(sum(${postings.amount}), 0)`,
    })
    .from(postings)
    .innerJoin(
      accounts,
      and(eq(accounts.id, postings.accountId), eq(accounts.kind, "cartao")),
    )
    .where(and(sql`${postings.amount} > 0`, contaNaVisao(accounts.id, contas)))
    .groupBy(accounts.id);
  return rows.map((r) => ({ cardId: r.cardId, total: BigInt(r.total) }));
}

/**
 * Faturas de cada cartão (S7/S8/S9): compras agrupadas pelo ciclo (vencimento
 * DERIVADO — R1, I5) com o status após aplicar os pagamentos (FIFO).
 */
export async function faturasPorCartao(contas: ContasVisiveis = null, ref: Date = hoje()) {
  const [compras, pagamentos] = await Promise.all([
    comprasNoCredito(contas),
    pagamentoPorCartao(contas),
  ]);
  const pagoPorCartao = new Map(pagamentos.map((p) => [p.cardId, p.total]));

  const porCartao = new Map<
    string,
    { nome: string; ciclo: { fechamento: number; vencimento: number } | null; compras: CompraCredito[] }
  >();
  for (const c of compras) {
    const e = porCartao.get(c.cardId) ?? {
      nome: c.cardName,
      ciclo:
        c.closingDay != null && c.dueDay != null
          ? { fechamento: c.closingDay, vencimento: c.dueDay }
          : null,
      compras: [],
    };
    e.compras.push({ data: c.occurredOn, valor: -c.amount, descricao: c.memo ?? undefined });
    porCartao.set(c.cardId, e);
  }

  return [...porCartao.entries()].map(([id, e]) => ({
    id,
    nome: e.nome,
    faturas: e.ciclo
      ? aplicarPagamentos(agruparEmFaturas(e.compras, e.ciclo, ref), pagoPorCartao.get(id) ?? ZERO)
      : [],
  }));
}
