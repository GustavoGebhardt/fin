/**
 * Visão por titular. Todos os usuários enxergam e alteram tudo; a
 * visão só RECORTA os números para os titulares escolhidos (ex.: só eu, só
 * fulano, todos). Recorte = contas reais (corrente/cartão/investimento) com
 * algum titular selecionado, mais as contas sem titular ("de todos").
 *
 * Lançamentos entram na visão quando tocam uma conta real visível; categorias,
 * renda, a-receber etc. são compartilhados e não têm titular.
 */
import "server-only";
import { and, eq, inArray, notExists, or, type SQL } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { db } from "@/db/client";
import { accountHolders, accounts, postings, user } from "@/db/schema";

/** Ids das contas reais visíveis; `null` = sem recorte (todas). */
export type ContasVisiveis = readonly string[] | null;

export const KINDS_COM_TITULAR = ["corrente", "cartao", "investimento"] as const;

export async function listUsuarios() {
  return db
    .select({ id: user.id, name: user.name, email: user.email, role: user.role })
    .from(user)
    .orderBy(user.createdAt);
}

/** Usuário com acesso (existe e não está banido) — para tokens OAuth do MCP. */
export async function usuarioComAcesso(id: string) {
  const [u] = await db
    .select({ id: user.id, name: user.name, role: user.role, banned: user.banned })
    .from(user)
    .where(eq(user.id, id));
  return u && !u.banned ? { id: u.id, name: u.name, role: u.role } : null;
}

/** Contas reais de qualquer um dos `userIds` + as sem titular. */
export async function contasDosTitulares(
  userIds: readonly string[],
): Promise<string[]> {
  const rows = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(
      and(
        inArray(accounts.kind, [...KINDS_COM_TITULAR]),
        or(
          inArray(
            accounts.id,
            db
              .select({ id: accountHolders.accountId })
              .from(accountHolders)
              .where(inArray(accountHolders.userId, [...userIds])),
          ),
          notExists(
            db
              .select({ id: accountHolders.accountId })
              .from(accountHolders)
              .where(eq(accountHolders.accountId, accounts.id)),
          ),
        ),
      ),
    );
  return rows.map((r) => r.id);
}

/** Condição: a coluna de conta está na visão (undefined = sem filtro). */
export function contaNaVisao(
  accountIdCol: AnySQLiteColumn,
  contas: ContasVisiveis,
): SQL | undefined {
  return contas ? inArray(accountIdCol, [...contas]) : undefined;
}

/** Condição: o lançamento toca alguma conta real da visão. */
export function entradaNaVisao(
  entryIdCol: AnySQLiteColumn,
  contas: ContasVisiveis,
): SQL | undefined {
  if (!contas) return undefined;
  return inArray(
    entryIdCol,
    db
      .select({ id: postings.entryId })
      .from(postings)
      .where(inArray(postings.accountId, [...contas])),
  );
}
