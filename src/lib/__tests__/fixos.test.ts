/**
 * Fixos: CRUD (editar/arquivar), campos novos, previsto × faturado,
 * enriquecimento da listagem e vínculo na fila de confirmação.
 */
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { limparMovimentos } from "./limpar";
import {
  accountHolders,
  accounts,
  categories,
  ledgerEntries,
  postings,
  recurringExpenses,
  stagingTransactions,
  user,
} from "@/db/schema";
import {
  arquivarFixo,
  criarFixo,
  editarFixo,
  lancarFixoDoMes,
} from "@/server/operacoes";
import {
  coincidenciasDeFixo,
  listRecurringExpenses,
  recurringComStatusMes,
} from "@/server/recurring";
import { confirmStaging, listPendingStagingComFixos } from "@/server/staging";
import { dataCivil, hoje } from "@/domain/dates";

const F = {
  user: "fx-user",
  corrente: "fx-corrente",
  cartao: "fx-cartao",
  cat: "fx-folha",
} as const;

beforeAll(async () => {
  await db
    .insert(user)
    .values({ id: F.user, name: "Gustavo Fixo", email: "gustavo.fixo@test" })
    .onConflictDoNothing();
  await db
    .insert(categories)
    .values({ id: F.cat, name: "Folha Fixo", valor: "necessidade", tempo: "fixo" })
    .onConflictDoNothing();
  await db
    .insert(accounts)
    .values([
      { id: F.corrente, kind: "corrente", name: "Corrente Fixo" },
      { id: F.cartao, kind: "cartao", name: "Cartão Fixo", cardClosingDay: 1, cardDueDay: 8 },
    ])
    .onConflictDoNothing();
  await db
    .insert(accountHolders)
    .values({ accountId: F.corrente, userId: F.user })
    .onConflictDoNothing();
});

beforeEach(limparMovimentos);

describe("CRUD de fixos", () => {
  it("cria, edita, arquiva e restaura sem apagar o vínculo do ledger", async () => {
    const criado = await criarFixo({
      descricao: "Academia",
      categoriaId: F.cat,
      contaId: F.corrente,
      valor: 12990n,
      tipoValor: "exato",
      diaPrevisto: 10,
      observacao: "plano anual",
      inicio: "2026-01",
    });
    expect("ok" in criado).toBe(true);
    if (!("ok" in criado)) return;

    const editado = await editarFixo(criado.id, {
      descricao: "Academia nova",
      categoriaId: F.cat,
      contaId: F.corrente,
      valor: 13990n,
      tipoValor: "estimado",
      diaPrevisto: 12,
      observacao: "reajuste",
      inicio: "2026-02",
    });
    expect(editado).toEqual({ ok: true });

    const [row] = await db.select().from(recurringExpenses).where(eq(recurringExpenses.id, criado.id));
    expect(row.description).toBe("Academia nova");
    expect(row.amountCents).toBe(13990n);
    expect(row.amountKind).toBe("estimado");
    expect(row.dueDay).toBe(12);
    expect(row.note).toBe("reajuste");
    expect(row.startsAt).toBe("2026-02");

    await lancarFixoDoMes(criado.id, F.user);
    expect(await arquivarFixo(criado.id, true)).toEqual({ ok: true });

    const ativos = await recurringComStatusMes(hoje());
    expect(ativos.find((r) => r.id === criado.id)).toBeUndefined();

    const todos = await listRecurringExpenses({ incluirArquivados: true });
    expect(todos.find((r) => r.id === criado.id)?.active).toBe(false);

    const lancs = await db
      .select({ id: ledgerEntries.id })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.recurringExpenseId, criado.id));
    expect(lancs).toHaveLength(1);

    expect(await arquivarFixo(criado.id, false)).toEqual({ ok: true });
    expect((await recurringComStatusMes(hoje())).find((r) => r.id === criado.id)?.active).toBe(true);
  });
});

describe("starts_at e listagem enriquecida", () => {
  it("não trata como pendente o fixo que só começa depois do mês", async () => {
    const criado = await criarFixo({
      descricao: "Aluguel novo",
      categoriaId: F.cat,
      contaId: F.corrente,
      valor: 220000n,
      inicio: "2099-01",
    });
    if (!("ok" in criado)) throw new Error("falhou criar");

    const recs = await recurringComStatusMes(dataCivil("2026-12-15"));
    const r = recs.find((x) => x.id === criado.id);
    expect(r?.vigenteNoMes).toBe(false);
    expect(r?.lancado).toBe(false);
  });

  it("devolve conta, titulares, categoria e campos novos", async () => {
    const criado = await criarFixo({
      descricao: "Luz",
      categoriaId: F.cat,
      contaId: F.corrente,
      valor: 18000n,
      tipoValor: "estimado",
      diaPrevisto: 15,
      observacao: "varia no verão",
    });
    if (!("ok" in criado)) throw new Error("falhou criar");

    const r = (await recurringComStatusMes(hoje())).find((x) => x.id === criado.id);
    expect(r?.accountName).toBe("Corrente Fixo");
    expect(r?.accountKind).toBe("corrente");
    expect(r?.categoryName).toBe("Folha Fixo");
    expect(r?.titulares.map((t) => t.name)).toContain("Gustavo Fixo");
    expect(r?.dueDay).toBe(15);
    expect(r?.note).toBe("varia no verão");
    expect(r?.amountKind).toBe("estimado");
    expect(r?.active).toBe(true);
  });
});

describe("previsto × faturado", () => {
  it("lança com o valor real e expõe a diferença", async () => {
    const criado = await criarFixo({
      descricao: "Luz",
      categoriaId: F.cat,
      contaId: F.corrente,
      valor: 18000n,
      tipoValor: "estimado",
    });
    if (!("ok" in criado)) throw new Error("falhou criar");

    const r = await lancarFixoDoMes(criado.id, F.user, 21437n);
    expect(r).toMatchObject({
      ok: true,
      jaLancado: false,
      previsto: 18000n,
      faturado: 21437n,
      diferenca: 3437n,
    });

    const linha = (await recurringComStatusMes(hoje())).find((x) => x.id === criado.id);
    expect(linha?.lancado).toBe(true);
    expect(linha?.faturado).toBe(21437n);
    expect(linha?.diferenca).toBe(3437n);

    const origem = await db
      .select({ amount: postings.amount })
      .from(postings)
      .innerJoin(ledgerEntries, eq(ledgerEntries.id, postings.entryId))
      .where(eq(ledgerEntries.recurringExpenseId, criado.id));
    expect(origem.some((p) => p.amount === -21437n)).toBe(true);
  });

  it("sem valor informado usa o previsto do cadastro", async () => {
    const criado = await criarFixo({
      descricao: "Streaming",
      categoriaId: F.cat,
      contaId: F.cartao,
      valor: 5590n,
    });
    if (!("ok" in criado)) throw new Error("falhou criar");
    const r = await lancarFixoDoMes(criado.id, F.user);
    expect(r).toMatchObject({ ok: true, previsto: 5590n, faturado: 5590n, diferenca: 0n });
  });
});

describe("fila de confirmação ↔ fixos", () => {
  async function stagingDespesa(amount: bigint, description = "CIA LUZ") {
    const id = crypto.randomUUID();
    await db.insert(stagingTransactions).values({
      id,
      source: "nubank-conta",
      dedupeKey: `fx:${id}`,
      accountId: F.corrente,
      occurredOn: hoje(),
      description,
      amount,
    });
    return id;
  }

  it("sugere vincular fixo pendente de valor próximo e, ao confirmar, marca lançado", async () => {
    const criado = await criarFixo({
      descricao: "Luz",
      categoriaId: F.cat,
      contaId: F.corrente,
      valor: 18000n,
      tipoValor: "estimado",
    });
    if (!("ok" in criado)) throw new Error("falhou criar");

    const sid = await stagingDespesa(-18400n);
    const pend = await listPendingStagingComFixos();
    const linha = pend.find((p) => p.id === sid);
    expect(linha?.coincidenciasFixo[0]).toMatchObject({
      fixoId: criado.id,
      lancadoNoMes: false,
      proximidade: "proximo",
    });

    const conf = await confirmStaging(sid, undefined, F.user, criado.id);
    expect(conf.error).toBeUndefined();

    const [entry] = await db
      .select()
      .from(ledgerEntries)
      .where(eq(ledgerEntries.recurringExpenseId, criado.id));
    expect(entry).toBeTruthy();

    const status = (await recurringComStatusMes(hoje())).find((x) => x.id === criado.id);
    expect(status?.lancado).toBe(true);
    expect(status?.faturado).toBe(18400n);
  });

  it("alerta quando o fixo da mesma conta e valor já foi lançado no mês", async () => {
    const criado = await criarFixo({
      descricao: "Academia",
      categoriaId: F.cat,
      contaId: F.corrente,
      valor: 12990n,
    });
    if (!("ok" in criado)) throw new Error("falhou criar");
    await lancarFixoDoMes(criado.id, F.user);

    const matches = await coincidenciasDeFixo({
      accountId: F.corrente,
      amount: -12990n,
      occurredOn: hoje(),
    });
    expect(matches[0]).toMatchObject({
      fixoId: criado.id,
      lancadoNoMes: true,
      proximidade: "igual",
    });

    const sid = await stagingDespesa(-12990n, "ACADEMIA");
    const conf = await confirmStaging(sid, F.cat, F.user, criado.id);
    expect(conf.error).toMatch(/já foi lançado/);
  });
});
