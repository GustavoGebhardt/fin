/**
 * Parcelamento (R1b): plano pai persiste; parcelas futuras são
 * PROJEÇÃO centavo-exata (allocate), nunca lançamentos antecipados.
 */
import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { accounts, installmentPlans, ledgerEntries, postings } from "@/db/schema";
import { allocate, ZERO, type Cents } from "@/domain/money";
import {
  projetarParcelas,
  parcelasFuturasComprometidas,
} from "@/domain/installments";
import { hoje, inicioDoMes } from "@/domain/dates";
import { ensureExpenseAccountForCategory } from "./catalog";
import { contaNaVisao, type ContasVisiveis } from "./visao";

/** Violação de regra de negócio do parcelamento — mensagem é segura para a UI. */
export class ParcelamentoInvalidoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ParcelamentoInvalidoError";
  }
}

/**
 * Cria um plano de parcelamento (R1b): grava a 1ª parcela como lançamento real
 * no cartão e registra o plano (realizadas = 1). As demais ficam como projeção.
 */
export async function createInstallmentPlan(input: {
  description?: string;
  cardAccountId: string;
  categoryId: string;
  total: Cents;
  count: number;
  firstDate: Date;
  autor?: string;
}): Promise<void> {
  const card = (
    await db.select().from(accounts).where(eq(accounts.id, input.cardAccountId))
  )[0];
  if (!card || card.kind !== "cartao" || card.cardClosingDay == null) {
    throw new ParcelamentoInvalidoError(
      "Parcelamento exige um cartão com ciclo definido",
    );
  }

  const despesaAccountId = await ensureExpenseAccountForCategory(input.categoryId);
  const valores = allocate(input.total, input.count);
  const planId = crypto.randomUUID();
  const entryId = crypto.randomUUID();

  await db.transaction(async (tx) => {
    await tx.insert(installmentPlans).values({
      id: planId,
      description: input.description,
      cardAccountId: input.cardAccountId,
      categoryId: input.categoryId,
      totalCents: input.total,
      count: input.count,
      firstDate: input.firstDate,
      realizadas: 1,
    });
    await tx.insert(ledgerEntries).values({
      id: entryId,
      occurredOn: input.firstDate,
      memo: `${input.description ?? "Parcelado"} (1/${input.count})`,
      createdBy: input.autor,
    });
    await tx.insert(postings).values([
      { id: crypto.randomUUID(), entryId, accountId: despesaAccountId, amount: valores[0] },
      { id: crypto.randomUUID(), entryId, accountId: input.cardAccountId, amount: -valores[0] },
    ]);
  });
}

/**
 * Casa uma parcela FATURADA com o plano a que pertence (a parcela vira real
 * quando o banco a fatura). Determinístico — mesmo cartão, mesmo nº de
 * parcelas e valor idêntico ao centavo da projeção:
 * - `a-realizar`: exatamente um plano com essa parcela ainda projetada;
 * - `ja-realizada`: a parcela já está no ledger (ex.: a 1ª, gravada ao criar o
 *   plano) — confirmar de novo duplicaria dívida e gasto;
 * - `undefined`: nenhum plano ou ambíguo — não adivinha.
 */
export async function casarParcelaFaturada(parcela: {
  cardAccountId: string;
  numero: number;
  total: number;
  valor: Cents;
}): Promise<
  | { status: "a-realizar"; id: string; categoryId: string }
  | { status: "ja-realizada" }
  | undefined
> {
  const planos = await db
    .select({
      id: installmentPlans.id,
      categoryId: installmentPlans.categoryId,
      totalCents: installmentPlans.totalCents,
      count: installmentPlans.count,
      realizadas: installmentPlans.realizadas,
    })
    .from(installmentPlans)
    .where(
      and(
        eq(installmentPlans.cardAccountId, parcela.cardAccountId),
        eq(installmentPlans.count, parcela.total),
      ),
    );
  const candidatos = planos.filter(
    (p) => allocate(p.totalCents, p.count)[parcela.numero - 1] === parcela.valor,
  );
  const pendentes = candidatos.filter((p) => p.realizadas < parcela.numero);
  if (pendentes.length === 1) {
    return { status: "a-realizar", id: pendentes[0].id, categoryId: pendentes[0].categoryId };
  }
  if (pendentes.length === 0 && candidatos.length > 0) return { status: "ja-realizada" };
  return undefined;
}

/** Planos de parcelamento com o ciclo do cartão (para projetar parcelas). */
export async function listInstallmentPlans(contas: ContasVisiveis = null) {
  return db
    .select({
      id: installmentPlans.id,
      description: installmentPlans.description,
      total: installmentPlans.totalCents,
      count: installmentPlans.count,
      firstDate: installmentPlans.firstDate,
      realizadas: installmentPlans.realizadas,
      cardName: accounts.name,
      closingDay: accounts.cardClosingDay,
      dueDay: accounts.cardDueDay,
    })
    .from(installmentPlans)
    .innerJoin(accounts, eq(accounts.id, installmentPlans.cardAccountId))
    .where(contaNaVisao(installmentPlans.cardAccountId, contas));
}

/** R4 — soma das parcelas futuras comprometidas de todos os planos. */
export async function totalParcelasFuturas(contas: ContasVisiveis = null): Promise<Cents> {
  const plans = await listInstallmentPlans(contas);
  let total = ZERO;
  for (const p of plans) {
    if (p.closingDay == null || p.dueDay == null) continue;
    const proj = projetarParcelas(
      { total: p.total, parcelas: p.count, primeiraCompra: p.firstDate },
      { fechamento: p.closingDay, vencimento: p.dueDay },
    );
    total += parcelasFuturasComprometidas(proj, p.realizadas);
  }
  return total;
}

/** Parcelas projetadas (não realizadas) com vencimento no mês de `ref`. */
export async function parcelasDoMes(
  ref: Date = hoje(),
  contas: ContasVisiveis = null,
): Promise<Cents> {
  const { inicio, proximo } = inicioDoMes(ref);
  const plans = await listInstallmentPlans(contas);
  let total = ZERO;
  for (const p of plans) {
    if (p.closingDay == null || p.dueDay == null) continue;
    const proj = projetarParcelas(
      { total: p.total, parcelas: p.count, primeiraCompra: p.firstDate },
      { fechamento: p.closingDay, vencimento: p.dueDay },
    );
    for (const parc of proj) {
      const v = parc.fatura.vencimento;
      if (parc.numero > p.realizadas && v >= inicio && v < proximo) total += parc.valor;
    }
  }
  return total;
}
