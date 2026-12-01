/**
 * Testes de integração do ledger — exercita o banco de dados real via
 * Testcontainers. O container e as migrations são gerenciados pelo
 * global-setup.ts (rodado antes desta suíte).
 */
import { describe, it, expect, beforeAll, beforeEach } from "vitest";

import { db } from "@/db/client";
import { limparMovimentos } from "./limpar";
import { accounts, categories, counterparties } from "@/db/schema";
import { listSpendableAccounts, listLeafCategories, listContasReais } from "@/server/catalog";
import { recordEntry, listEntries, estornarEntry, editarDespesaSimples, getEntryForEdit, listLancamentosResumo } from "@/server/entries";
import { montarDespesa } from "@/domain/entries";
import { UnbalancedEntryError } from "@/domain/ledger";

// ── fixtures ────────────────────────────────────────────────────────────────

const F = {
  corrente: "ti-corrente",
  cartao: "ti-cartao",
  catGrupo: "ti-grupo",
  catFolha: "ti-folha",
  despesa: "despesa:ti-folha",
  cp: "ti-cp",
} as const;

const truncateLedger = limparMovimentos;

beforeAll(async () => {
  await db.insert(categories).values([
    { id: F.catGrupo, name: "Grupo Integração" },
    {
      id: F.catFolha,
      name: "Folha Integração",
      parentId: F.catGrupo,
      valor: "necessidade",
      tempo: "variavel",
    },
  ]).onConflictDoNothing();

  await db.insert(accounts).values([
    { id: F.corrente, kind: "corrente", name: "Corrente Integração" },
    {
      id: F.cartao,
      kind: "cartao",
      name: "Cartão Integração",
      cardClosingDay: 1,
      cardDueDay: 8,
    },
    {
      id: F.despesa,
      kind: "despesa",
      name: "Folha Integração",
      categoryId: F.catFolha,
    },
  ]).onConflictDoNothing();

  await db.insert(counterparties).values([
    { id: F.cp, name: "Contraparte Integração" },
  ]).onConflictDoNothing();
});

// ── recordEntry / listEntries ────────────────────────────────────────────────

describe("recordEntry + listEntries", () => {
  beforeEach(truncateLedger);

  it("grava e recupera uma despesa simples", async () => {
    const postings = montarDespesa({
      despesaAccountId: F.despesa,
      origemAccountId: F.corrente,
      valor: 5000n, // R$ 50,00
    });

    const id = await recordEntry({
      occurredOn: new Date("2026-01-15"),
      memo: "Supermercado",
      postings,
    });

    const entries = await listEntries();
    const entry = entries.find((e) => e.id === id);
    expect(entry).toBeDefined();
    expect(entry!.memo).toBe("Supermercado");
    expect(entry!.postings).toHaveLength(2);

    const despPosting = entry!.postings.find((p) => p.kind === "despesa");
    expect(despPosting?.amount).toBe(5000n);
  });

  it("rejeita entrada não balanceada com UnbalancedEntryError", async () => {
    await expect(
      recordEntry({
        occurredOn: new Date(),
        postings: [{ accountId: F.corrente, amount: 1000n }], // desbalanceado
      }),
    ).rejects.toBeInstanceOf(UnbalancedEntryError);
  });

  it("grava múltiplas entradas independentes", async () => {
    const p = montarDespesa({ despesaAccountId: F.despesa, origemAccountId: F.corrente, valor: 100n });
    await recordEntry({ occurredOn: new Date("2026-01-10"), postings: p });
    await recordEntry({ occurredOn: new Date("2026-01-20"), postings: p });

    const entries = await listEntries();
    expect(entries.length).toBeGreaterThanOrEqual(2);
  });
});

// ── estornarEntry ────────────────────────────────────────────────────────────

describe("estornarEntry", () => {
  beforeEach(truncateLedger);

  it("cria um evento de estorno com partidas negadas", async () => {
    const p = montarDespesa({ despesaAccountId: F.despesa, origemAccountId: F.corrente, valor: 3000n });
    const id = await recordEntry({ occurredOn: new Date(), memo: "Para estornar", postings: p });

    const result = await estornarEntry(id);
    expect(result.error).toBeUndefined();

    const entries = await listEntries();
    const reversal = entries.find((e) => e.reversalOfEntryId === id);
    expect(reversal).toBeDefined();
    expect(reversal!.postings.find((p) => p.kind === "despesa")?.amount).toBe(-3000n);
  });

  it("bloqueia estornar um estorno", async () => {
    const p = montarDespesa({ despesaAccountId: F.despesa, origemAccountId: F.corrente, valor: 200n });
    const id = await recordEntry({ occurredOn: new Date(), postings: p });
    await estornarEntry(id);

    const entries = await listEntries();
    const reversalId = entries.find((e) => e.reversalOfEntryId === id)!.id;
    const result = await estornarEntry(reversalId);
    expect(result.error).toMatch(/estorno/i);
  });

  it("bloqueia estornar um lançamento já estornado", async () => {
    const p = montarDespesa({ despesaAccountId: F.despesa, origemAccountId: F.corrente, valor: 200n });
    const id = await recordEntry({ occurredOn: new Date(), postings: p });
    await estornarEntry(id);

    const result = await estornarEntry(id);
    expect(result.error).toMatch(/já estornado/i);
  });
});

// ── editarDespesaSimples ────────────────────────────────────────────────────

describe("editarDespesaSimples", () => {
  beforeEach(truncateLedger);

  it("estorna e relança na mesma operação", async () => {
    const p = montarDespesa({ despesaAccountId: F.despesa, origemAccountId: F.corrente, valor: 3000n });
    const id = await recordEntry({ occurredOn: new Date(), memo: "Original", postings: p });

    const novo = montarDespesa({ despesaAccountId: F.despesa, origemAccountId: F.corrente, valor: 4500n });
    const result = await editarDespesaSimples({
      originalId: id,
      novo: { occurredOn: new Date(), memo: "Corrigido", postings: novo },
    });
    expect(result.error).toBeUndefined();

    const entries = await listEntries();
    expect(entries).toHaveLength(3); // original + estorno + substituto
    const saldoDespesa = entries
      .flatMap((e) => e.postings)
      .filter((x) => x.kind === "despesa")
      .reduce((acc, x) => acc + x.amount, 0n);
    expect(saldoDespesa).toBe(4500n); // 3000 − 3000 + 4500
  });

  it("é atômica: relançamento inválido desfaz o estorno (nada é gravado)", async () => {
    const p = montarDespesa({ despesaAccountId: F.despesa, origemAccountId: F.corrente, valor: 3000n });
    const id = await recordEntry({ occurredOn: new Date(), memo: "Original", postings: p });

    await expect(
      editarDespesaSimples({
        originalId: id,
        // Desbalanceado de propósito: recordEntry lança DENTRO da transação.
        novo: {
          occurredOn: new Date(),
          postings: [{ accountId: F.despesa, amount: 100n }],
        },
      }),
    ).rejects.toThrow(UnbalancedEntryError);

    const entries = await listEntries();
    expect(entries).toHaveLength(1); // só o original — estorno órfão não existe
    expect(entries[0]!.id).toBe(id);
  });

  it("não grava nada ao editar um lançamento já estornado", async () => {
    const p = montarDespesa({ despesaAccountId: F.despesa, origemAccountId: F.corrente, valor: 200n });
    const id = await recordEntry({ occurredOn: new Date(), postings: p });
    await estornarEntry(id);

    const novo = montarDespesa({ despesaAccountId: F.despesa, origemAccountId: F.corrente, valor: 300n });
    const result = await editarDespesaSimples({
      originalId: id,
      novo: { occurredOn: new Date(), postings: novo },
    });
    expect(result.error).toMatch(/já estornado/i);

    const entries = await listEntries();
    expect(entries).toHaveLength(2); // original + estorno, sem substituto
  });
});

// ── archived filtering ────────────────────────────────────────────────────────

describe("archived filtering", () => {
  const archivedAccountId = "ti-archived-corrente";
  const archivedCatId = "ti-archived-cat";

  beforeAll(async () => {
    await db.insert(accounts).values([
      { id: archivedAccountId, kind: "corrente", name: "Arquivada", archived: true },
    ]).onConflictDoNothing();

    await db.insert(categories).values([
      {
        id: archivedCatId,
        name: "Cat Arquivada",
        valor: "superfluo",
        tempo: "variavel",
        archived: true,
      },
    ]).onConflictDoNothing();
  });

  it("listSpendableAccounts não retorna contas arquivadas", async () => {
    const contas = await listSpendableAccounts();
    const ids = contas.map((c) => c.id);
    expect(ids).toContain(F.corrente);
    expect(ids).toContain(F.cartao);
    expect(ids).not.toContain(archivedAccountId);
  });

  it("listLeafCategories não retorna categorias arquivadas", async () => {
    const cats = await listLeafCategories();
    const ids = cats.map((c) => c.id);
    expect(ids).toContain(F.catFolha);
    expect(ids).not.toContain(archivedCatId);
  });

  it("listContasReais({ incluirArquivadas }) retorna arquivadas (para CRUD)", async () => {
    const contas = await listContasReais({ incluirArquivadas: true });
    const ids = contas.map((c) => c.id);
    expect(ids).toContain(archivedAccountId);
  });
});

// ── getEntryForEdit ───────────────────────────────────────────────────────────

describe("getEntryForEdit", () => {
  beforeEach(truncateLedger);

  it("retorna dados de pré-preenchimento para despesa simples", async () => {
    const p = montarDespesa({ despesaAccountId: F.despesa, origemAccountId: F.corrente, valor: 7500n });
    const id = await recordEntry({ occurredOn: new Date("2026-03-01"), memo: "Editável", postings: p });

    const data = await getEntryForEdit(id);
    expect(data).not.toBeNull();
    expect(data!.id).toBe(id);
    expect(data!.valor).toBe(7500n);
    expect(data!.contaId).toBe(F.corrente);
    expect(data!.categoriaId).toBe(F.catFolha);
    expect(data!.memo).toBe("Editável");
  });

  it("retorna null para um estorno (não editável)", async () => {
    const p = montarDespesa({ despesaAccountId: F.despesa, origemAccountId: F.corrente, valor: 100n });
    const id = await recordEntry({ occurredOn: new Date(), postings: p });
    await estornarEntry(id);

    const entries = await listEntries();
    const reversalId = entries.find((e) => e.reversalOfEntryId === id)!.id;
    expect(await getEntryForEdit(reversalId)).toBeNull();
  });

  it("retorna null para entrada já estornada", async () => {
    const p = montarDespesa({ despesaAccountId: F.despesa, origemAccountId: F.corrente, valor: 100n });
    const id = await recordEntry({ occurredOn: new Date(), postings: p });
    await estornarEntry(id);

    expect(await getEntryForEdit(id)).toBeNull();
  });
});

// ── listLancamentosResumo ─────────────────────────────────────────────────────

describe("listLancamentosResumo", () => {
  beforeEach(truncateLedger);

  it("marca isEditable=true para despesa simples ativa", async () => {
    const p = montarDespesa({ despesaAccountId: F.despesa, origemAccountId: F.corrente, valor: 1000n });
    const id = await recordEntry({ occurredOn: new Date(), memo: "Editável", postings: p });

    const resumo = await listLancamentosResumo();
    const item = resumo.find((r) => r.id === id);
    expect(item?.isEditable).toBe(true);
  });

  it("marca isEditable=false para estornos e estornados", async () => {
    const p = montarDespesa({ despesaAccountId: F.despesa, origemAccountId: F.corrente, valor: 1000n });
    const id = await recordEntry({ occurredOn: new Date(), postings: p });
    await estornarEntry(id);

    const resumo = await listLancamentosResumo();
    const original = resumo.find((r) => r.id === id);
    expect(original?.isEditable).toBe(false);
    expect(original?.isReversed).toBe(true);

    const reversal = resumo.find((r) => r.isReversal);
    expect(reversal?.isEditable).toBe(false);
  });
});
