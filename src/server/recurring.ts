/**
 * Fixos recorrentes / previsão do mês (R6, S2): o piso fixo é a soma dos
 * fixos ainda não lançados; a ocorrência do mês vira lançamento real.
 */
import "server-only";
import { and, eq, gte, isNotNull, lt, notExists } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { db, type DbClient } from "@/db/client";
import {
  accountHolders,
  accounts,
  categories,
  ledgerEntries,
  postings,
  recurringExpenses,
  user,
} from "@/db/schema";
import { sum, type Cents } from "@/domain/money";
import { montarDespesa } from "@/domain/entries";
import { hoje, inicioDoMes } from "@/domain/dates";
import {
  diferencaPrevistoFaturado,
  fixoVigenteNoMes,
  proximidadeDeValor,
  type AmountKind,
  type ProximidadeValor,
} from "@/domain/recurring";
import { recordEntry } from "./entries";
import { ensureExpenseAccountForCategory } from "./catalog";
import { contaNaVisao, type ContasVisiveis } from "./visao";

const estorno = alias(ledgerEntries, "estorno");

export type TitularFixo = { id: string; name: string };

export type FixoDoMes = {
  id: string;
  description: string;
  amount: Cents;
  amountKind: AmountKind;
  dueDay: number | null;
  note: string | null;
  startsAt: string | null;
  active: boolean;
  categoryId: string;
  categoryName: string;
  accountId: string;
  accountName: string;
  accountKind: string;
  titulares: TitularFixo[];
  vigenteNoMes: boolean;
  lancado: boolean;
  faturado: Cents | null;
  diferenca: Cents | null;
};

export type CoincidenciaFixo = {
  fixoId: string;
  descricao: string;
  previsto: Cents;
  amountKind: AmountKind;
  lancadoNoMes: boolean;
  proximidade: ProximidadeValor;
};

/**
 * Ocorrências de fixos lançadas no mês de `ref` que NÃO foram estornadas — um
 * fixo lançado e depois estornado volta a ser pendente (piso e botão de lançar).
 */
async function ocorrenciasDoMes(dbc: DbClient, ref: Date) {
  const { inicio, proximo } = inicioDoMes(ref);
  const rows = await dbc
    .select({
      recurringId: ledgerEntries.recurringExpenseId,
      entryId: ledgerEntries.id,
      accountId: postings.accountId,
      amount: postings.amount,
    })
    .from(ledgerEntries)
    .innerJoin(postings, eq(postings.entryId, ledgerEntries.id))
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

  const porFixo = new Map<string, { entryId: string; porConta: Map<string, Cents> }>();
  for (const r of rows) {
    if (!r.recurringId) continue;
    const atual = porFixo.get(r.recurringId) ?? { entryId: r.entryId, porConta: new Map() };
    atual.porConta.set(r.accountId, r.amount);
    porFixo.set(r.recurringId, atual);
  }
  return porFixo;
}

function faturadoDaOcorrencia(
  ocorrencia: { porConta: Map<string, Cents> } | undefined,
  accountId: string,
): Cents | null {
  if (!ocorrencia) return null;
  const naOrigem = ocorrencia.porConta.get(accountId);
  if (naOrigem == null) return null;
  return naOrigem < 0n ? -naOrigem : naOrigem;
}

async function titularesPorConta(): Promise<Map<string, TitularFixo[]>> {
  const rows = await db
    .select({ accountId: accountHolders.accountId, id: user.id, name: user.name })
    .from(accountHolders)
    .innerJoin(user, eq(user.id, accountHolders.userId));
  const mapa = new Map<string, TitularFixo[]>();
  for (const t of rows) {
    const lista = mapa.get(t.accountId) ?? [];
    lista.push({ id: t.id, name: t.name });
    mapa.set(t.accountId, lista);
  }
  return mapa;
}

async function listarFixosBase(opts: {
  contas?: ContasVisiveis;
  incluirArquivados?: boolean;
}) {
  return db
    .select({
      id: recurringExpenses.id,
      description: recurringExpenses.description,
      amount: recurringExpenses.amountCents,
      amountKind: recurringExpenses.amountKind,
      dueDay: recurringExpenses.dueDay,
      note: recurringExpenses.note,
      startsAt: recurringExpenses.startsAt,
      active: recurringExpenses.active,
      categoryId: recurringExpenses.categoryId,
      categoryName: categories.name,
      accountId: recurringExpenses.accountId,
      accountName: accounts.name,
      accountKind: accounts.kind,
    })
    .from(recurringExpenses)
    .innerJoin(accounts, eq(accounts.id, recurringExpenses.accountId))
    .innerJoin(categories, eq(categories.id, recurringExpenses.categoryId))
    .where(
      and(
        opts.incluirArquivados ? undefined : eq(recurringExpenses.active, true),
        contaNaVisao(recurringExpenses.accountId, opts.contas ?? null),
      ),
    );
}

function montarFixo(
  r: Awaited<ReturnType<typeof listarFixosBase>>[number],
  titulares: TitularFixo[],
  ocorrencias: Map<string, { entryId: string; porConta: Map<string, Cents> }>,
  ref: Date,
): FixoDoMes {
  const vigenteNoMes = r.active && fixoVigenteNoMes(r.startsAt, ref);
  const ocorrencia = ocorrencias.get(r.id);
  const lancado = vigenteNoMes && !!ocorrencia;
  const faturado = lancado ? faturadoDaOcorrencia(ocorrencia, r.accountId) : null;
  return {
    ...r,
    amountKind: r.amountKind as AmountKind,
    titulares,
    vigenteNoMes,
    lancado,
    faturado,
    diferenca: faturado != null ? diferencaPrevistoFaturado(r.amount, faturado) : null,
  };
}

/** Fixos recorrentes ativos com a marca de já lançado (ou não) no mês de `ref`. */
export async function recurringComStatusMes(
  ref: Date = hoje(),
  contas: ContasVisiveis = null,
): Promise<FixoDoMes[]> {
  const [recs, ocorrencias, titulares] = await Promise.all([
    listarFixosBase({ contas }),
    ocorrenciasDoMes(db, ref),
    titularesPorConta(),
  ]);
  return recs.map((r) => montarFixo(r, titulares.get(r.accountId) ?? [], ocorrencias, ref));
}

/** Cadastro completo, inclusive arquivados — tela de previsão e MCP. */
export async function listRecurringExpenses(opts: { incluirArquivados?: boolean } = {}) {
  const ref = hoje();
  const [recs, ocorrencias, titulares] = await Promise.all([
    listarFixosBase({ incluirArquivados: opts.incluirArquivados }),
    ocorrenciasDoMes(db, ref),
    titularesPorConta(),
  ]);
  return recs.map((r) => montarFixo(r, titulares.get(r.accountId) ?? [], ocorrencias, ref));
}

/** R6 (parte fixa) — soma dos fixos vigentes ainda NÃO lançados no mês. */
export async function fixosPendentesDoMes(
  ref: Date = hoje(),
  contas: ContasVisiveis = null,
): Promise<Cents> {
  const recs = await recurringComStatusMes(ref, contas);
  return sum(recs.filter((r) => r.vigenteNoMes && !r.lancado).map((r) => r.amount));
}

export type RecurringInput = {
  description: string;
  categoryId: string;
  accountId: string;
  amount: Cents;
  amountKind?: AmountKind;
  dueDay?: number | null;
  note?: string | null;
  startsAt?: string | null;
};

export async function createRecurringExpense(input: RecurringInput): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(recurringExpenses).values({
    id,
    description: input.description,
    categoryId: input.categoryId,
    accountId: input.accountId,
    amountCents: input.amount,
    amountKind: input.amountKind ?? "exato",
    dueDay: input.dueDay ?? null,
    note: input.note ?? null,
    startsAt: input.startsAt ?? null,
  });
  return id;
}

export async function updateRecurringExpense(id: string, input: RecurringInput): Promise<void> {
  await db
    .update(recurringExpenses)
    .set({
      description: input.description,
      categoryId: input.categoryId,
      accountId: input.accountId,
      amountCents: input.amount,
      amountKind: input.amountKind ?? "exato",
      dueDay: input.dueDay ?? null,
      note: input.note ?? null,
      startsAt: input.startsAt ?? null,
    })
    .where(eq(recurringExpenses.id, id));
}

export async function setRecurringActive(id: string, active: boolean): Promise<void> {
  await db.update(recurringExpenses).set({ active }).where(eq(recurringExpenses.id, id));
}

export async function getRecurringExpense(id: string) {
  const [r] = await db.select().from(recurringExpenses).where(eq(recurringExpenses.id, id));
  return r ?? null;
}

export type OcorrenciaFixoResultado =
  | { error: string }
  | {
      ok: true;
      jaLancado: boolean;
      previsto: Cents;
      faturado: Cents;
      diferenca: Cents;
    };

/**
 * Registra a ocorrência (lançamento) de um fixo recorrente no mês. Idempotente
 * por mês: duplo clique ou duas abas não lançam o mesmo fixo duas vezes.
 * `valorFaturado` opcional substitui o previsto no lançamento (luz, água, gás).
 */
export async function registrarOcorrenciaFixo(
  recurringId: string,
  autor?: string,
  valorFaturado?: Cents,
): Promise<OcorrenciaFixoResultado> {
  const r = await getRecurringExpense(recurringId);
  if (!r) return { error: `Fixo recorrente inexistente: ${recurringId}` };
  if (!r.active) return { error: "Fixo arquivado — restaure antes de lançar" };

  const previsto = r.amountCents;
  const faturado = valorFaturado ?? previsto;
  if (faturado <= 0n) return { error: "O valor faturado deve ser positivo" };

  const despesaAccountId = await ensureExpenseAccountForCategory(r.categoryId);
  const postingsLanc = montarDespesa({
    despesaAccountId,
    origemAccountId: r.accountId,
    valor: faturado,
  });
  const dia = hoje();

  return db.transaction(async (tx) => {
    // BEGIN IMMEDIATE (src/db/client.ts) serializa lançamentos concorrentes do
    // mesmo fixo: a checagem abaixo nunca vê um estado já ultrapassado.
    const jaLancados = await ocorrenciasDoMes(tx, dia);
    const existente = jaLancados.get(r.id);
    if (existente) {
      const jaFaturado = faturadoDaOcorrencia(existente, r.accountId) ?? previsto;
      return {
        ok: true as const,
        jaLancado: true,
        previsto,
        faturado: jaFaturado,
        diferenca: diferencaPrevistoFaturado(previsto, jaFaturado),
      };
    }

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
    return {
      ok: true as const,
      jaLancado: false,
      previsto,
      faturado,
      diferenca: diferencaPrevistoFaturado(previsto, faturado),
    };
  });
}

/**
 * Casa uma linha importada (mesma conta, valor igual/próximo) com fixos do mês
 * da data da transação. Pendente → sugestão de vincular; já lançado → alerta.
 */
export async function coincidenciasDeFixo(input: {
  accountId: string;
  amount: Cents;
  occurredOn: Date;
}): Promise<CoincidenciaFixo[]> {
  if (input.amount >= 0n) return [];
  const recs = await recurringComStatusMes(input.occurredOn);
  const abs = -input.amount;
  const matches: CoincidenciaFixo[] = [];
  for (const r of recs) {
    if (!r.vigenteNoMes || r.accountId !== input.accountId) continue;
    const proximidade = proximidadeDeValor(abs, r.amount);
    if (!proximidade) continue;
    matches.push({
      fixoId: r.id,
      descricao: r.description,
      previsto: r.amount,
      amountKind: r.amountKind,
      lancadoNoMes: r.lancado,
      proximidade,
    });
  }
  matches.sort((a, b) => {
    if (a.lancadoNoMes !== b.lancadoNoMes) return a.lancadoNoMes ? 1 : -1;
    if (a.proximidade !== b.proximidade) return a.proximidade === "igual" ? -1 : 1;
    return 0;
  });
  return matches;
}
