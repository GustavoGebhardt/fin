/**
 * Fixos recorrentes / previsão do mês (R6, S2): o piso fixo é a soma dos
 * fixos ainda não lançados; a ocorrência do mês vira lançamento real.
 */
import "server-only";
import { and, eq, gte, isNotNull, lt, notExists } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { db, type DbClient } from "@/db/client";
import { ledgerEntries, recurringExpenses } from "@/db/schema";
import { sum, type Cents } from "@/domain/money";
import { montarDespesa } from "@/domain/entries";
import { hoje, inicioDoMes } from "@/domain/dates";
import { recordEntry } from "./entries";
import { ensureExpenseAccountForCategory } from "./catalog";
import { contaNaVisao, type ContasVisiveis } from "./visao";

const estorno = alias(ledgerEntries, "estorno");

/**
 * Ocorrências de fixos lançadas no mês de `ref` que NÃO foram estornadas — um
 * fixo lançado e depois estornado volta a ser pendente (piso e botão de lançar).
 */
function ocorrenciasDoMes(dbc: DbClient, ref: Date) {
  const { inicio, proximo } = inicioDoMes(ref);
  return dbc
    .selectDistinct({ id: ledgerEntries.recurringExpenseId })
    .from(ledgerEntries)
    .where(
      and(
        isNotNull(ledgerEntries.recurringExpenseId),
        gte(ledgerEntries.occurredOn, inicio),
        lt(ledgerEntries.occurredOn, proximo),
        notExists(
          dbc
            .select({ id: estorno.id })
            .from(estorno)
            .where(eq(estorno.reversalOfEntryId, ledgerEntries.id)),
        ),
      ),
    );
}

/** Fixos recorrentes ativos com a marca de já lançado (ou não) no mês de `ref`. */
export async function recurringComStatusMes(
  ref: Date = hoje(),
  contas: ContasVisiveis = null,
) {
  const [recs, lancadosRows] = await Promise.all([
    db
      .select({
        id: recurringExpenses.id,
        description: recurringExpenses.description,
        amount: recurringExpenses.amountCents,
        categoryId: recurringExpenses.categoryId,
        accountId: recurringExpenses.accountId,
      })
      .from(recurringExpenses)
      .where(
        and(eq(recurringExpenses.active, true), contaNaVisao(recurringExpenses.accountId, contas)),
      ),
    ocorrenciasDoMes(db, ref),
  ]);
  const lancados = new Set(lancadosRows.map((r) => r.id));
  return recs.map((r) => ({ ...r, lancado: lancados.has(r.id) }));
}

/** R6 (parte fixa) — soma dos fixos recorrentes ainda NÃO lançados no mês. */
export async function fixosPendentesDoMes(
  ref: Date = hoje(),
  contas: ContasVisiveis = null,
): Promise<Cents> {
  const recs = await recurringComStatusMes(ref, contas);
  return sum(recs.filter((r) => !r.lancado).map((r) => r.amount));
}

export async function listRecurringExpenses() {
  return db
    .select({
      id: recurringExpenses.id,
      description: recurringExpenses.description,
      amount: recurringExpenses.amountCents,
    })
    .from(recurringExpenses)
    .where(eq(recurringExpenses.active, true));
}

export async function createRecurringExpense(input: {
  description: string;
  categoryId: string;
  accountId: string;
  amount: Cents;
}): Promise<void> {
  await db.insert(recurringExpenses).values({
    id: crypto.randomUUID(),
    description: input.description,
    categoryId: input.categoryId,
    accountId: input.accountId,
    amountCents: input.amount,
  });
}

/**
 * Registra a ocorrência (lançamento) de um fixo recorrente no mês. Idempotente
 * por mês: duplo clique ou duas abas não lançam o mesmo fixo duas vezes.
 */
export async function registrarOcorrenciaFixo(
  recurringId: string,
  autor?: string,
): Promise<void> {
  const r = (
    await db.select().from(recurringExpenses).where(eq(recurringExpenses.id, recurringId))
  )[0];
  if (!r) throw new Error(`Fixo recorrente inexistente: ${recurringId}`);

  const despesaAccountId = await ensureExpenseAccountForCategory(r.categoryId);
  const postingsLanc = montarDespesa({
    despesaAccountId,
    origemAccountId: r.accountId,
    valor: r.amountCents,
  });
  const dia = hoje();

  await db.transaction(async (tx) => {
    // BEGIN IMMEDIATE (src/db/client.ts) serializa lançamentos concorrentes do
    // mesmo fixo: a checagem abaixo nunca vê um estado já ultrapassado.
    const jaLancados = await ocorrenciasDoMes(tx, dia);
    if (jaLancados.some((l) => l.id === r.id)) return;

    await recordEntry(
      {
        occurredOn: dia,
        memo: `${r.description} (fixo)`,
        recurringExpenseId: r.id,
        createdBy: autor,
        postings: postingsLanc,
      },
      tx,
    );
  });
}
