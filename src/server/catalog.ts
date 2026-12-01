/**
 * Catálogo: contas, categorias e contrapartes — lookups e CRUD (fase E).
 *
 * As contas derivadas (`despesa:<cat>`, `a_receber:<cp>`, IOF) são garantidas
 * aqui de forma idempotente (`onConflictDoNothing`), então podem ser chamadas
 * fora de transação sem risco.
 */
import "server-only";
import { eq, and, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db/client";
import {
  accountHolders,
  accounts,
  categories,
  counterparties,
  postings,
  user,
} from "@/db/schema";
import { contaNaVisao, KINDS_COM_TITULAR, type ContasVisiveis } from "./visao";
import type { AccountKind } from "@/domain/ledger";

// ─── Contas ─────────────────────────────────────────────────────────────────

/** Contas onde o dinheiro pode sair: correntes e cartões (para o lançamento). */
export async function listSpendableAccounts() {
  return db
    .select({
      id: accounts.id,
      name: accounts.name,
      kind: accounts.kind,
      institution: accounts.institution,
    })
    .from(accounts)
    .where(
      and(
        inArray(accounts.kind, ["corrente", "cartao"]),
        eq(accounts.archived, false),
      ),
    );
}

/** Contas de investimento (destinos de aporte). */
export async function listInvestmentAccounts() {
  return db
    .select({ id: accounts.id, name: accounts.name })
    .from(accounts)
    .where(and(eq(accounts.kind, "investimento"), eq(accounts.archived, false)));
}

export type Titular = { id: string; name: string };

/**
 * Contas reais (corrente, cartão, investimento) com saldo derivado, instituição
 * e titulares — para o dashboard e o CRUD. `incluirArquivadas` só no CRUD.
 */
export async function listContasReais(
  opts: { contas?: ContasVisiveis; incluirArquivadas?: boolean } = {},
) {
  const [rows, titulares] = await Promise.all([
    db
      .select({
        id: accounts.id,
        name: accounts.name,
        kind: accounts.kind,
        institution: accounts.institution,
        cardClosingDay: accounts.cardClosingDay,
        cardDueDay: accounts.cardDueDay,
        archived: accounts.archived,
        saldo: sql<string>`coalesce(sum(${postings.amount}), 0)`,
      })
      .from(accounts)
      .leftJoin(postings, eq(postings.accountId, accounts.id))
      .where(
        and(
          inArray(accounts.kind, [...KINDS_COM_TITULAR]),
          opts.incluirArquivadas ? undefined : eq(accounts.archived, false),
          contaNaVisao(accounts.id, opts.contas ?? null),
        ),
      )
      .groupBy(accounts.id)
      .orderBy(accounts.kind, accounts.name),
    db
      .select({ accountId: accountHolders.accountId, id: user.id, name: user.name })
      .from(accountHolders)
      .innerJoin(user, eq(user.id, accountHolders.userId)),
  ]);
  const porConta = new Map<string, Titular[]>();
  for (const t of titulares) {
    const l = porConta.get(t.accountId) ?? [];
    l.push({ id: t.id, name: t.name });
    porConta.set(t.accountId, l);
  }
  return rows.map((r) => ({
    ...r,
    kind: r.kind as "corrente" | "cartao" | "investimento",
    saldo: BigInt(r.saldo),
    titulares: porConta.get(r.id) ?? [],
  }));
}

/** Cria/edita conta real e substitui os titulares (vazio = "de todos"). */
export async function upsertConta(input: {
  id?: string;
  name: string;
  kind: "corrente" | "cartao" | "investimento";
  institution: string | null;
  cardClosingDay: number | null;
  cardDueDay: number | null;
  titulares: readonly string[];
}): Promise<void> {
  await db.transaction(async (tx) => {
    let id = input.id;
    if (id) {
      await tx
        .update(accounts)
        .set({
          name: input.name,
          institution: input.institution,
          cardClosingDay: input.cardClosingDay,
          cardDueDay: input.cardDueDay,
        })
        .where(eq(accounts.id, id));
      await tx.delete(accountHolders).where(eq(accountHolders.accountId, id));
    } else {
      id = crypto.randomUUID();
      await tx.insert(accounts).values({
        id,
        kind: input.kind,
        name: input.name,
        institution: input.institution,
        cardClosingDay: input.cardClosingDay,
        cardDueDay: input.cardDueDay,
      });
    }
    const accountId = id;
    if (input.titulares.length > 0) {
      await tx
        .insert(accountHolders)
        .values(input.titulares.map((userId) => ({ accountId, userId })));
    }
  });
}

export async function setContaArchived(id: string, archived: boolean): Promise<void> {
  await db.update(accounts).set({ archived }).where(eq(accounts.id, id));
}

/**
 * Valida, na fronteira, que a conta existe, está ativa e é de um dos tipos
 * aceitos pela operação. Os selects só oferecem opções válidas, mas o POST de
 * uma Server Action é forjável: sem isto dá para lançar despesa "saindo" da
 * conta de renda, pagar fatura num investimento, conciliar uma despesa etc.
 */
export async function contaAtivaDoTipo(
  id: string,
  kinds: readonly AccountKind[],
): Promise<boolean> {
  const [row] = await db
    .select({ kind: accounts.kind, archived: accounts.archived })
    .from(accounts)
    .where(eq(accounts.id, id));
  return !!row && !row.archived && kinds.includes(row.kind);
}

// ─── Categorias ─────────────────────────────────────────────────────────────

/** Categoria classificável: folha (tem os dois eixos) e não arquivada. */
export async function categoriaFolhaAtiva(id: string): Promise<boolean> {
  const [row] = await db
    .select({ valor: categories.valor, archived: categories.archived })
    .from(categories)
    .where(eq(categories.id, id));
  return !!row && row.valor != null && !row.archived;
}

/** Categorias-folha (carregam os dois eixos) — opções de classificação. */
export async function listLeafCategories() {
  return db
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .where(and(isNotNull(categories.valor), eq(categories.archived, false)));
}

/** Todas as categorias (grupos + folhas), incluindo arquivadas — para a tela /categorias. */
export async function listAllCategories() {
  return db
    .select({
      id: categories.id,
      name: categories.name,
      parentId: categories.parentId,
      valor: categories.valor,
      tempo: categories.tempo,
      archived: categories.archived,
    })
    .from(categories)
    .orderBy(categories.parentId, categories.name);
}

export async function upsertCategoria(input: {
  id?: string;
  name: string;
  group: boolean;
  parentId: string | null;
  valor: "necessidade" | "superfluo" | null;
  tempo: "fixo" | "variavel" | null;
}): Promise<{ error?: string }> {
  const values = {
    name: input.name,
    parentId: input.group ? null : input.parentId,
    valor: input.group ? null : input.valor,
    tempo: input.group ? null : input.tempo,
  };

  if (input.id) {
    await db.update(categories).set(values).where(eq(categories.id, input.id));
    return {};
  }

  // Slug como PK: o conflito é detectado pela constraint, sem race de
  // check-then-insert (duas criações simultâneas não passam as duas).
  const slug = toSlug(input.name);
  const inserted = await db
    .insert(categories)
    .values({ id: slug, ...values })
    .onConflictDoNothing()
    .returning({ id: categories.id });
  if (inserted.length === 0) {
    return { error: `Já existe uma categoria com o ID "${slug}". Tente um nome diferente.` };
  }
  return {};
}

/** Arquiva uma categoria; grupos com folhas ativas são bloqueados. */
export async function archiveCategoria(id: string): Promise<{ error?: string }> {
  const activeLeaves = await db
    .select({ id: categories.id })
    .from(categories)
    .where(
      and(
        eq(categories.parentId, id),
        eq(categories.archived, false),
        isNotNull(categories.valor),
      ),
    );
  if (activeLeaves.length > 0) {
    return { error: "Grupo com folhas ativas — arquive as folhas antes." };
  }

  await db.update(categories).set({ archived: true }).where(eq(categories.id, id));
  return {};
}

export async function restoreCategoria(id: string): Promise<void> {
  await db.update(categories).set({ archived: false }).where(eq(categories.id, id));
}

/**
 * Garante a conta de despesa correspondente a uma categoria (id `despesa:<cat>`),
 * herdando nome e vínculo de categoria. Retorna o id da conta.
 */
export async function ensureExpenseAccountForCategory(
  categoryId: string,
): Promise<string> {
  const rows = await db
    .select()
    .from(categories)
    .where(eq(categories.id, categoryId));
  const cat = rows[0];
  if (!cat) throw new Error(`Categoria inexistente: ${categoryId}`);
  // Grupo não tem eixos: despesa nele sumiria do Espelho dos eixos (S4).
  if (cat.valor == null) throw new Error(`Categoria é um grupo: ${categoryId}`);

  const accountId = `despesa:${cat.id}`;
  await db
    .insert(accounts)
    .values({ id: accountId, kind: "despesa", name: cat.name, categoryId: cat.id })
    .onConflictDoNothing();
  return accountId;
}

/** Conta de despesa dedicada ao IOF (R8) — fica fora do gasto por categoria. */
export async function ensureIofAccount(): Promise<string> {
  await db
    .insert(accounts)
    .values({ id: "despesa:iof", kind: "despesa", name: "IOF" })
    .onConflictDoNothing();
  return "despesa:iof";
}

// ─── Contrapartes ───────────────────────────────────────────────────────────

/** Lista de contrapartes ativas (para selects). */
export async function listCounterparties() {
  return db
    .select({ id: counterparties.id, name: counterparties.name })
    .from(counterparties)
    .where(eq(counterparties.archived, false));
}

/** Todas as contrapartes, incluindo arquivadas — para a tela /contrapartes. */
export async function listAllCounterparties() {
  return db
    .select({
      id: counterparties.id,
      name: counterparties.name,
      archived: counterparties.archived,
      createdAt: counterparties.createdAt,
    })
    .from(counterparties)
    .orderBy(counterparties.name);
}

export async function upsertContraparte(input: {
  id?: string;
  name: string;
}): Promise<{ error?: string }> {
  if (input.id) {
    await db
      .update(counterparties)
      .set({ name: input.name })
      .where(eq(counterparties.id, input.id));
    return {};
  }

  const slug = toSlug(input.name);
  const inserted = await db
    .insert(counterparties)
    .values({ id: slug, name: input.name })
    .onConflictDoNothing()
    .returning({ id: counterparties.id });
  if (inserted.length === 0) {
    return { error: `Já existe uma contraparte com o ID "${slug}". Tente um nome diferente.` };
  }
  return {};
}

export async function setContraparteArchived(
  id: string,
  archived: boolean,
): Promise<void> {
  await db
    .update(counterparties)
    .set({ archived })
    .where(eq(counterparties.id, id));
}

// ─── Utilitários ────────────────────────────────────────────────────────────

export function toSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
