/**
 * Multiusuário: visão por titular e destino de extrato importado.
 */
import { describe, it, expect, beforeAll, beforeEach } from "vitest";

import { db } from "@/db/client";
import { limparMovimentos } from "./limpar";
import { accountHolders, accounts, categories, user } from "@/db/schema";
import { recordEntry, listEntries } from "@/server/entries";
import { contasDosTitulares } from "@/server/visao";
import { resolverContaDoExtrato } from "@/server/staging";
import { montarDespesa, montarTransferencia } from "@/domain/entries";
import { saldoContasCorrentes } from "@/domain/views";

const A = "mu-user-a";
const B = "mu-user-b";
const C = {
  a: "mu-conta-a", // só A — Nubank
  b: "mu-conta-b", // só B — Nubank
  conj: "mu-conta-conj", // A e B — Sicredi
  livre: "mu-conta-livre", // sem titular — Inter
  desp: "despesa:mu-folha",
};

beforeAll(async () => {
  await db
    .insert(user)
    .values([
      { id: A, name: "Ana", email: "ana@mu.test" },
      { id: B, name: "Bia", email: "bia@mu.test" },
    ])
    .onConflictDoNothing();
  await db
    .insert(categories)
    .values({ id: "mu-folha", name: "Folha MU", valor: "necessidade", tempo: "variavel" })
    .onConflictDoNothing();
  await db
    .insert(accounts)
    .values([
      { id: C.a, kind: "corrente", name: "Nubank Ana", institution: "Nubank" },
      { id: C.b, kind: "corrente", name: "Nubank Bia", institution: "Nubank" },
      { id: C.conj, kind: "corrente", name: "Sicredi conjunta", institution: "Sicredi" },
      { id: C.livre, kind: "corrente", name: "Inter", institution: "Inter" },
      { id: C.desp, kind: "despesa", name: "Folha MU", categoryId: "mu-folha" },
    ])
    .onConflictDoNothing();
  await db
    .insert(accountHolders)
    .values([
      { accountId: C.a, userId: A },
      { accountId: C.b, userId: B },
      { accountId: C.conj, userId: A },
      { accountId: C.conj, userId: B },
    ])
    .onConflictDoNothing();
});

beforeEach(limparMovimentos);

describe("contasDosTitulares", () => {
  it("inclui as próprias, as conjuntas e as sem titular — não as de outro", async () => {
    const contas = await contasDosTitulares([A]);
    expect(contas).toEqual(expect.arrayContaining([C.a, C.conj, C.livre]));
    expect(contas).not.toContain(C.b);
  });
});

describe("listEntries com visão", () => {
  it("recorta lançamentos e partidas de contas fora da visão", async () => {
    // Ana transfere 100 da conta dela para a da Bia; Bia gasta 30.
    await recordEntry({
      occurredOn: new Date(),
      postings: montarTransferencia({ deAccountId: C.a, paraAccountId: C.b, valor: 10000n }),
    });
    await recordEntry({
      occurredOn: new Date(),
      postings: montarDespesa({ despesaAccountId: C.desp, origemAccountId: C.b, valor: 3000n }),
    });

    const visaoAna = await listEntries(await contasDosTitulares([A]));
    expect(visaoAna).toHaveLength(1); // a despesa da Bia não aparece
    expect(saldoContasCorrentes(visaoAna)).toBe(-10000n); // saiu da conta dela

    const tudo = await listEntries();
    expect(saldoContasCorrentes(tudo)).toBe(-3000n);
  });
});

describe("resolverContaDoExtrato", () => {
  it("com vários do mesmo banco, exige escolha; com um, resolve sozinho", async () => {
    const nubank = await resolverContaDoExtrato({ kind: "corrente", institution: "Nubank" });
    expect("error" in nubank && nubank.error).toMatch(/mais de uma/);

    const sicredi = await resolverContaDoExtrato({ kind: "corrente", institution: "Sicredi" });
    expect(sicredi).toEqual({ accountId: C.conj });
  });

  it("recusa conta escolhida de tipo diferente do arquivo", async () => {
    const r = await resolverContaDoExtrato({ kind: "cartao", institution: "Nubank" }, C.a);
    expect("error" in r).toBe(true);
  });
});
