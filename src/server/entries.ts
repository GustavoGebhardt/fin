/**
 * Núcleo do ledger na camada de aplicação — gravação e
 * leitura de eventos/partidas. Toda gravação valida o balanço (soma = 0)
 * ANTES de tocar o banco, e grava evento + lançamentos numa transação.
 *
 * Funções de escrita aceitam um `DbClient` para compor fluxos atômicos
 * maiores (ex.: edição = estorno + relançamento na MESMA transação).
 */
import "server-only";
import { eq, inArray, isNotNull } from "drizzle-orm";
import { entradaNaVisao, KINDS_COM_TITULAR, type ContasVisiveis } from "./visao";
import { db, type DbClient } from "@/db/client";
import {
  accounts,
  ledgerEntries,
  postings,
  user,
} from "@/db/schema";
import { sum, ZERO, type Cents } from "@/domain/money";
import {
  type LedgerEntry,
  type Posting,
  type AccountKind,
  UnbalancedEntryError,
} from "@/domain/ledger";

/** Garante que uma conta exista (idempotente). */
export async function ensureAccount(a: {
  id: string;
  kind: AccountKind;
  name: string;
}): Promise<void> {
  await db.insert(accounts).values(a).onConflictDoNothing();
}

/**
 * Lê os eventos do ledger reconstruídos como entidades do domínio.
 *
 * Com visão: só eventos que tocam uma conta real visível, e sem as
 * partidas de contas reais FORA da visão — uma transferência minha para uma
 * conta de outro titular aparece como saída da minha conta, não como dinheiro
 * parado na dele. (O evento recortado deixa de fechar em zero; as visões só
 * somam por tipo de conta, então isso é o que se quer.)
 */
export async function listEntries(contas: ContasVisiveis = null): Promise<LedgerEntry[]> {
  const [entryRows, postingRows] = await Promise.all([
    db.select().from(ledgerEntries).where(entradaNaVisao(ledgerEntries.id, contas)),
    db
      .select({
        entryId: postings.entryId,
        accountId: postings.accountId,
        amount: postings.amount,
        kind: accounts.kind,
      })
      .from(postings)
      .innerJoin(accounts, eq(postings.accountId, accounts.id)),
  ]);

  const visiveis = contas ? new Set(contas) : null;
  const comTitular: readonly string[] = KINDS_COM_TITULAR;
  const byEntry = new Map<string, Posting[]>();
  for (const p of postingRows) {
    if (visiveis && comTitular.includes(p.kind) && !visiveis.has(p.accountId)) continue;
    const list = byEntry.get(p.entryId) ?? [];
    list.push({ accountId: p.accountId, kind: p.kind, amount: p.amount });
    byEntry.set(p.entryId, list);
  }

  return entryRows.map((e) => ({
    id: e.id,
    occurredOn: e.occurredOn,
    memo: e.memo ?? undefined,
    reversalOfEntryId: e.reversalOfEntryId ?? undefined,
    postings: byEntry.get(e.id) ?? [],
  }));
}

export interface RecordEntryInput {
  occurredOn: Date;
  memo?: string;
  /** Liga a ocorrência a um fixo recorrente (R6). */
  recurringExpenseId?: string;
  /** Se for um estorno, o id do evento revertido. */
  reversalOfEntryId?: string;
  /** Usuário que registrou (auditoria multiusuário). */
  createdBy?: string;
  postings: ReadonlyArray<{ accountId: string; amount: Cents }>;
}

async function insertEntry(
  tx: DbClient,
  entryId: string,
  input: RecordEntryInput,
): Promise<void> {
  await tx.insert(ledgerEntries).values({
    id: entryId,
    occurredOn: input.occurredOn,
    memo: input.memo,
    recurringExpenseId: input.recurringExpenseId,
    reversalOfEntryId: input.reversalOfEntryId,
    createdBy: input.createdBy,
  });
  await tx.insert(postings).values(
    input.postings.map((p) => ({
      id: crypto.randomUUID(),
      entryId,
      accountId: p.accountId,
      amount: p.amount,
    })),
  );
}

/**
 * Grava um evento balanceado (evento + lançamentos) numa transação.
 * Aceita uma transação em andamento (`dbc`) para compor fluxos atômicos maiores.
 */
export async function recordEntry(
  input: RecordEntryInput,
  dbc: DbClient = db,
): Promise<string> {
  const total = sum(input.postings.map((p) => p.amount));
  if (total !== ZERO) throw new UnbalancedEntryError(total);

  const entryId = crypto.randomUUID();
  if (dbc === db) {
    await db.transaction(async (tx) => insertEntry(tx, entryId, input));
  } else {
    await insertEntry(dbc, entryId, input);
  }
  return entryId;
}

/**
 * Estorna um lançamento (reversão append-only): grava um evento com as partidas
 * negadas. Bloqueia estornar um estorno ou algo já estornado.
 */
export async function estornarEntry(
  entryId: string,
  dbc: DbClient = db,
  autor?: string,
): Promise<{ error?: string }> {
  const entry = (
    await dbc.select().from(ledgerEntries).where(eq(ledgerEntries.id, entryId))
  )[0];
  if (!entry) return { error: "Lançamento não encontrado" };
  if (entry.reversalOfEntryId) return { error: "Não dá para estornar um estorno" };

  const jaEstornado = (
    await dbc
      .select({ id: ledgerEntries.id })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.reversalOfEntryId, entryId))
  )[0];
  if (jaEstornado) return { error: "Lançamento já estornado" };

  const ps = await dbc
    .select({ accountId: postings.accountId, amount: postings.amount })
    .from(postings)
    .where(eq(postings.entryId, entryId));
  if (ps.length === 0) return { error: "Lançamento sem partidas" };

  await recordEntry(
    {
      // Data do ORIGINAL: o estorno anula no mesmo mês/fatura em que o fato
      // ocorreu. Datar hoje deslocaria gasto entre meses (S6) e ciclos (S9).
      occurredOn: entry.occurredOn,
      memo: `Estorno: ${entry.memo ?? entryId.slice(0, 8)}`,
      reversalOfEntryId: entryId,
      createdBy: autor,
      postings: ps.map((p) => ({ accountId: p.accountId, amount: -p.amount })),
    },
    dbc,
  );
  return {};
}

/**
 * Edita uma despesa simples preservando o append-only (I2): estorna o
 * lançamento original e grava o substituto na MESMA transação — ou os dois
 * acontecem, ou nenhum. Nunca fica um estorno órfão sem o relançamento.
 */
export async function editarDespesaSimples(input: {
  originalId: string;
  novo: RecordEntryInput;
}): Promise<{ error?: string }> {
  return db.transaction(async (tx) => {
    const estorno = await estornarEntry(input.originalId, tx, input.novo.createdBy);
    if (estorno.error) return estorno;
    await recordEntry(input.novo, tx);
    return {};
  });
}

/**
 * Valor exibido de um lançamento: o que SAIU das contas reais (despesa com
 * reembolso conta 1×, não despesa + a-receber); sem saída real (renda,
 * ajuste), o que entrou.
 */
function valorDoLancamento(ps: readonly Posting[]): Cents {
  const reais = ps.filter((p) => (KINDS_COM_TITULAR as readonly string[]).includes(p.kind));
  const saiu = sum(reais.filter((p) => p.amount < 0n).map((p) => -p.amount));
  if (saiu > 0n) return saiu;
  return sum(ps.filter((p) => p.amount > 0n).map((p) => p.amount));
}

/**
 * Lançamentos para a lista do dashboard (mais recentes primeiro), com marcação
 * de estorno/estornado, categoria (nome da conta de despesa) e autor.
 */
export async function listLancamentosResumo(contas: ContasVisiveis = null, limite = 50) {
  const [entries, reversals, extras] = await Promise.all([
    listEntries(contas),
    db
      .select({ id: ledgerEntries.id, of: ledgerEntries.reversalOfEntryId })
      .from(ledgerEntries)
      .where(isNotNull(ledgerEntries.reversalOfEntryId)),
    db
      .select({
        id: ledgerEntries.id,
        createdAt: ledgerEntries.createdAt,
        autor: user.name,
      })
      .from(ledgerEntries)
      .leftJoin(user, eq(user.id, ledgerEntries.createdBy)),
  ]);
  const isReversalSet = new Set(reversals.map((r) => r.id));
  const isReversedSet = new Set(reversals.map((r) => r.of));
  const extra = new Map(extras.map((e) => [e.id, e]));

  const despesaIds = [
    ...new Set(entries.flatMap((e) => e.postings.filter((p) => p.kind === "despesa").map((p) => p.accountId))),
  ];
  const nomes = new Map(
    despesaIds.length === 0
      ? []
      : (
          await db
            .select({ id: accounts.id, name: accounts.name })
            .from(accounts)
            .where(inArray(accounts.id, despesaIds))
        ).map((a) => [a.id, a.name]),
  );

  return entries
    .map((e) => {
      const isReversal = isReversalSet.has(e.id);
      const isReversed = isReversedSet.has(e.id);
      const despesa = e.postings.find((p) => p.kind === "despesa");
      const tipo: "despesa" | "renda" | "movimento" = despesa
        ? "despesa"
        : e.postings.some((p) => p.kind === "renda")
          ? "renda"
          : "movimento";
      const isEditable =
        !isReversal &&
        !isReversed &&
        e.postings.length === 2 &&
        !!despesa &&
        e.postings.some((p) => p.kind === "corrente" || p.kind === "cartao");
      return {
        id: e.id,
        memo: e.memo ?? "—",
        occurredOn: e.occurredOn,
        createdAt: extra.get(e.id)?.createdAt ?? e.occurredOn,
        autor: extra.get(e.id)?.autor ?? null,
        categoria: despesa ? (nomes.get(despesa.accountId) ?? null) : null,
        tipo,
        valor: valorDoLancamento(e.postings),
        isReversal,
        isReversed,
        isEditable,
      };
    })
    .sort(
      (a, b) =>
        b.occurredOn.getTime() - a.occurredOn.getTime() ||
        b.createdAt.getTime() - a.createdAt.getTime(),
    )
    .slice(0, limite);
}

/**
 * Carrega os dados de uma despesa simples para pré-preencher o formulário de
 * edição. Retorna null se o lançamento não for editável (não é despesa simples,
 * já foi estornado, ou é ele próprio um estorno).
 */
export async function getEntryForEdit(id: string) {
  const [entryRow] = await db
    .select()
    .from(ledgerEntries)
    .where(eq(ledgerEntries.id, id));

  if (!entryRow) return null;
  if (entryRow.reversalOfEntryId) return null; // é um estorno

  const [alreadyReversed] = await db
    .select({ id: ledgerEntries.id })
    .from(ledgerEntries)
    .where(eq(ledgerEntries.reversalOfEntryId, id));

  if (alreadyReversed) return null; // já foi estornado

  const postingRows = await db
    .select({
      accountId: postings.accountId,
      amount: postings.amount,
      kind: accounts.kind,
      categoryId: accounts.categoryId,
    })
    .from(postings)
    .innerJoin(accounts, eq(accounts.id, postings.accountId))
    .where(eq(postings.entryId, id));

  if (postingRows.length !== 2) return null;

  const despesa = postingRows.find((p) => p.kind === "despesa");
  const origem = postingRows.find(
    (p) => p.kind === "corrente" || p.kind === "cartao",
  );

  if (!despesa || !origem) return null;

  return {
    id: entryRow.id,
    occurredOn: entryRow.occurredOn,
    memo: entryRow.memo ?? "",
    valor: despesa.amount,
    contaId: origem.accountId,
    categoriaId: despesa.categoryId ?? null,
  };
}
