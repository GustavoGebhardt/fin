/**
 * Integração das regras corrigidas na revisão 2026-10-26: concorrência
 * (estorno, confirmação, fixo do mês) e casamento de parcela faturada.
 */
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { limparMovimentos } from "./limpar";
import {
  accounts,
  categories,
  installmentPlans,
  ledgerEntries,
  recurringExpenses,
  stagingTransactions,
} from "@/db/schema";
import { recordEntry, estornarEntry } from "@/server/entries";
import { confirmStaging } from "@/server/staging";
import { createInstallmentPlan } from "@/server/installments";
import { recurringComStatusMes, registrarOcorrenciaFixo } from "@/server/recurring";
import { montarDespesa } from "@/domain/entries";
import { hoje } from "@/domain/dates";

const F = {
  corrente: "rn-corrente",
  cartao: "rn-cartao",
  cat: "rn-folha",
  despesa: "despesa:rn-folha",
} as const;

const limpar = limparMovimentos;

beforeAll(async () => {
  await db
    .insert(categories)
    .values({ id: F.cat, name: "Folha RN", valor: "necessidade", tempo: "variavel" })
    .onConflictDoNothing();
  await db
    .insert(accounts)
    .values([
      { id: F.corrente, kind: "corrente", name: "Corrente RN" },
      { id: F.cartao, kind: "cartao", name: "Cartão RN", cardClosingDay: 1, cardDueDay: 8 },
    ])
    .onConflictDoNothing();
});

beforeEach(limpar);

function stagingFatura(numero: number, total: number, amount: bigint) {
  const id = crypto.randomUUID();
  return db
    .insert(stagingTransactions)
    .values({
      id,
      source: "nubank-fatura",
      dedupeKey: `rn:${id}`,
      accountId: F.cartao,
      occurredOn: new Date("2026-05-10T00:00:00Z"),
      description: "Loja X",
      amount,
      installmentNumero: numero,
      installmentTotal: total,
    })
    .then(() => id);
}

describe("estorno concorrente", () => {
  it("só um estorno passa (índice único no banco)", async () => {
    const p = montarDespesa({ despesaAccountId: F.despesa, origemAccountId: F.corrente, valor: 100n });
    await db
      .insert(accounts)
      .values({ id: F.despesa, kind: "despesa", name: "Folha RN", categoryId: F.cat })
      .onConflictDoNothing();
    const id = await recordEntry({ occurredOn: new Date("2026-03-15T12:00:00Z"), postings: p });

    await Promise.allSettled([estornarEntry(id), estornarEntry(id), estornarEntry(id)]);

    const estornos = await db
      .select({ occurredOn: ledgerEntries.occurredOn })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.reversalOfEntryId, id));
    expect(estornos).toHaveLength(1);
    // Estorno datado no dia do original (não desloca gasto entre meses).
    expect(estornos[0].occurredOn.toISOString().slice(0, 10)).toBe("2026-03-15");
  });
});

describe("confirmStaging", () => {
  it("confirmações simultâneas gravam um único lançamento", async () => {
    const id = await stagingFatura(1, 1, -5000n);
    const rs = await Promise.all([confirmStaging(id, F.cat), confirmStaging(id, F.cat)]);
    expect(rs.filter((r) => !r.error)).toHaveLength(1);
    const [n] = await db.select({ n: sql<string>`count(*)` }).from(ledgerEntries);
    expect(Number(n.n)).toBe(1);
  });

  it("recusa categoria-grupo/inexistente", async () => {
    const id = await stagingFatura(1, 1, -5000n);
    expect((await confirmStaging(id, "nao-existe")).error).toBe("Categoria inválida");
  });

  it("parcela faturada avança o plano, herda a categoria e não duplica a 1ª", async () => {
    await createInstallmentPlan({
      description: "TV",
      cardAccountId: F.cartao,
      categoryId: F.cat,
      total: 30000n,
      count: 3,
      firstDate: new Date("2026-04-10T12:00:00Z"),
    });

    // 1/3 já foi gravada pelo plano: confirmar de novo duplicaria.
    const p1 = await stagingFatura(1, 3, -10000n);
    expect((await confirmStaging(p1)).error).toMatch(/já lançada/);

    // 2/3 sem categoria escolhida: herda a do plano e realiza a parcela.
    const p2 = await stagingFatura(2, 3, -10000n);
    expect((await confirmStaging(p2)).error).toBeUndefined();
    const [plano] = await db.select().from(installmentPlans);
    expect(plano.realizadas).toBe(2);
  });
});

describe("registrarOcorrenciaFixo", () => {
  it("é idempotente no mês e volta a pendente se estornado", async () => {
    await db.insert(recurringExpenses).values({
      id: "rn-fixo",
      description: "Academia",
      categoryId: F.cat,
      accountId: F.corrente,
      amountCents: 12000n,
    });

    await Promise.all([registrarOcorrenciaFixo("rn-fixo"), registrarOcorrenciaFixo("rn-fixo")]);
    const lancs = await db
      .select({ id: ledgerEntries.id })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.recurringExpenseId, "rn-fixo"));
    expect(lancs).toHaveLength(1);
    expect((await recurringComStatusMes(hoje())).find((r) => r.id === "rn-fixo")?.lancado).toBe(true);

    await estornarEntry(lancs[0].id);
    expect((await recurringComStatusMes(hoje())).find((r) => r.id === "rn-fixo")?.lancado).toBe(false);
  });
});
