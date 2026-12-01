/**
 * Tags/Projetos (S5): dimensão ortogonal que cruza categorias.
 */
import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { accounts, entryTags, postings, tags } from "@/db/schema";
import { entradaNaVisao, type ContasVisiveis } from "./visao";

/** Tags/Projetos disponíveis (dimensão ortogonal). */
export async function listTags() {
  return db.select({ id: tags.id, name: tags.name }).from(tags);
}

/** Anexa tags a um evento (idempotente). */
export async function attachTagsToEntry(
  entryId: string,
  tagIds: readonly string[],
): Promise<void> {
  if (tagIds.length === 0) return;
  await db
    .insert(entryTags)
    .values(tagIds.map((tagId) => ({ entryId, tagId })))
    .onConflictDoNothing();
}

/** S5 — custo (líquido) por projeto/tag: soma das despesas dos eventos marcados. */
export async function custoPorTag(contas: ContasVisiveis = null) {
  const rows = await db
    .select({
      id: tags.id,
      name: tags.name,
      total: sql<string>`coalesce(sum(case when ${accounts.kind} = 'despesa' then ${postings.amount} else 0 end), 0)`,
    })
    .from(tags)
    .leftJoin(
      entryTags,
      and(eq(entryTags.tagId, tags.id), entradaNaVisao(entryTags.entryId, contas)),
    )
    .leftJoin(postings, eq(postings.entryId, entryTags.entryId))
    .leftJoin(accounts, eq(accounts.id, postings.accountId))
    .groupBy(tags.id, tags.name);
  return rows.map((r) => ({ ...r, total: BigInt(r.total) }));
}
