/**
 * Dados de DEMONSTRAÇÃO (só desenvolvimento): dois usuários, contas pessoais e
 * conjuntas, três meses de lançamentos, fixos, parcelamento, a-receber,
 * aporte e itens na fila de confirmação — para ver o app "vivo".
 *
 * Uso:  npm run db:demo
 *
 * Recusa rodar em produção ou se o ledger já tiver lançamentos.
 *
 * Credenciais de teste (apenas para este banco de dev):
 *   admin   demo.admin@financeiro.local   / demo-admin-2026
 *   usuário demo.convidado@financeiro.local / demo-convidado-2026
 */
import { prepareDatabase } from "../src/db/bootstrap";
import { openDb } from "../src/db/open";
import { sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";

import * as schema from "../src/db/schema";
import {
  account,
  accountHolders,
  accounts,
  counterparties,
  entryTags,
  installmentPlans,
  ledgerEntries,
  postings,
  recurringExpenses,
  stagingTransactions,
  tags,
  user,
} from "../src/db/schema";
import { allocate, type Cents } from "../src/domain/money";
import { montarDespesa, montarTransferencia, type PostingInput } from "../src/domain/entries";
import { hojeIso } from "../src/domain/dates";

const ADMIN = { id: "demo-admin", name: "Admin Demo", email: "demo.admin@financeiro.local", senha: "demo-admin-2026" };
const PARC = { id: "demo-convidado", name: "Convidado Demo", email: "demo.convidado@financeiro.local", senha: "demo-convidado-2026" };

const R = (reais: number): Cents => BigInt(Math.round(reais * 100));

/** Data civil relativa a hoje: `mes` 0 = mês atual, -1 = anterior…; dia limitado ao mês. */
function dia(mes: number, d: number): Date {
  const [y, m] = hojeIso().split("-").map(Number);
  const ultimo = new Date(Date.UTC(y, m - 1 + mes + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + mes, Math.min(d, ultimo), 12));
}
const hojeDia = Number(hojeIso().slice(8, 10));

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Demo não roda em produção.");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida");
  await prepareDatabase(url);
  const db = openDb(url);

  try {
    const [{ n }] = await db.select({ n: sql<string>`count(*)` }).from(ledgerEntries);
    if (Number(n) > 0) throw new Error("O ledger já tem lançamentos — rode a demo num banco limpo.");

    // ── usuários ──────────────────────────────────────────────────────────
    for (const [u, role] of [[ADMIN, "admin"], [PARC, "user"]] as const) {
      await db
        .insert(user)
        .values({ id: u.id, name: u.name, email: u.email, emailVerified: true, role })
        .onConflictDoNothing();
      await db
        .insert(account)
        .values({
          id: `${u.id}-cred`,
          accountId: u.id,
          providerId: "credential",
          userId: u.id,
          password: await hashPassword(u.senha),
        })
        .onConflictDoNothing();
    }

    // ── contas reais + titulares ─────────────────────────────────────────
    const contas = [
      { id: "demo-nu-g", kind: "corrente", name: "Nubank", institution: "Nubank", donos: [ADMIN.id] },
      { id: "demo-mp-g", kind: "corrente", name: "Mercado Pago", institution: "Mercado Pago", donos: [ADMIN.id] },
      { id: "demo-nu-m", kind: "corrente", name: "Nubank do convidado", institution: "Nubank", donos: [PARC.id] },
      { id: "demo-sic", kind: "corrente", name: "Sicredi conjunta", institution: "Sicredi", donos: [ADMIN.id, PARC.id] },
      { id: "demo-cc-nu-g", kind: "cartao", name: "Cartão Nubank", institution: "Nubank", donos: [ADMIN.id], f: 25, v: 2 },
      { id: "demo-cc-nu-m", kind: "cartao", name: "Cartão do convidado", institution: "Nubank", donos: [PARC.id], f: 5, v: 12 },
      { id: "demo-cc-sic", kind: "cartao", name: "Cartão Sicredi casa", institution: "Sicredi", donos: [ADMIN.id, PARC.id], f: 19, v: 28 },
      { id: "demo-reserva", kind: "investimento", name: "Reserva de emergência", institution: "Sicredi", donos: [ADMIN.id, PARC.id] },
    ] as const;
    for (const c of contas) {
      await db.insert(accounts).values({
        id: c.id,
        kind: c.kind,
        name: c.name,
        institution: c.institution,
        cardClosingDay: "f" in c ? c.f : null,
        cardDueDay: "v" in c ? c.v : null,
      });
      await db.insert(accountHolders).values(c.donos.map((userId) => ({ accountId: c.id, userId })));
    }

    // Contas de despesa das categorias usadas (como ensureExpenseAccountForCategory faz).
    const cats = ["mercado", "casa-manutencao", "restaurantes-delivery", "cafe-lanches", "streaming", "academia", "combustivel-app", "lazer-geral", "medico-farmacia", "presentes", "eletronicos"];
    const nomes = await db.select({ id: schema.categories.id, name: schema.categories.name }).from(schema.categories);
    for (const id of cats) {
      const cat = nomes.find((x) => x.id === id);
      if (!cat) throw new Error(`Categoria do seed ausente: ${id} `);
      await db.insert(accounts).values({ id: `despesa:${id}`, kind: "despesa", name: cat.name, categoryId: id }).onConflictDoNothing();
    }
    await db.insert(accounts).values({ id: "renda", kind: "renda", name: "Renda" }).onConflictDoNothing();
    await db.insert(counterparties).values({ id: "demo-mae", name: "Mãe" }).onConflictDoNothing();
    await db.insert(accounts).values({ id: "a_receber:demo-mae", kind: "a_receber", name: "Mãe", counterpartyId: "demo-mae" }).onConflictDoNothing();
    await db.insert(tags).values({ id: "demo-viagem", name: "Viagem de fim de ano" }).onConflictDoNothing();

    // ── fixos ────────────────────────────────────────────────────────────
    const fixos = [
      { id: "demo-fx-aluguel", description: "Aluguel", categoryId: "casa-manutencao", accountId: "demo-sic", amountCents: R(2200) },
      { id: "demo-fx-academia", description: "Academia", categoryId: "academia", accountId: "demo-nu-g", amountCents: R(129.9) },
      { id: "demo-fx-stream", description: "Streaming", categoryId: "streaming", accountId: "demo-cc-nu-g", amountCents: R(55.9) },
    ];
    await db.insert(recurringExpenses).values(fixos);

    // ── lançamentos ──────────────────────────────────────────────────────
    let seq = 0;
    async function lancar(
      data: Date,
      memo: string,
      ps: PostingInput[],
      autor: string,
      extra: { fixo?: string; tag?: string } = {},
    ) {
      const id = `demo-e${++seq}`;
      await db.insert(ledgerEntries).values({ id, occurredOn: data, memo, createdBy: autor, recurringExpenseId: extra.fixo });
      await db.insert(postings).values(ps.map((p, i) => ({ id: `${id}-${i}`, entryId: id, accountId: p.accountId, amount: p.amount })));
      if (extra.tag) await db.insert(entryTags).values({ entryId: id, tagId: extra.tag });
    }
    const despesa = (cat: string, origem: string, v: Cents) =>
      montarDespesa({ despesaAccountId: `despesa:${cat}`, origemAccountId: origem, valor: v });
    const transf = (de: string, para: string, v: Cents) =>
      montarTransferencia({ deAccountId: de, paraAccountId: para, valor: v });

    for (const mes of [-2, -1, 0]) {
      const passou = (d: number) => mes < 0 || d <= hojeDia;
      if (passou(5)) {
        await lancar(dia(mes, 5), "Salário", transf("renda", "demo-nu-g", R(8200)), ADMIN.id);
        await lancar(dia(mes, 5), "Salário", transf("renda", "demo-nu-m", R(6100)), PARC.id);
        await lancar(dia(mes, 6), "Transferência para a conta da casa", transf("demo-nu-g", "demo-sic", R(2000)), ADMIN.id);
        await lancar(dia(mes, 6), "Transferência para a conta da casa", transf("demo-nu-m", "demo-sic", R(1600)), PARC.id);
      }
      if (passou(8)) await lancar(dia(mes, 8), "Aluguel (fixo)", despesa("casa-manutencao", "demo-sic", R(2200)), ADMIN.id, { fixo: "demo-fx-aluguel" });
      if (passou(10)) await lancar(dia(mes, 10), "Academia (fixo)", despesa("academia", "demo-nu-g", R(129.9)), ADMIN.id, { fixo: "demo-fx-academia" });
      if (passou(3) && mes < 0) await lancar(dia(mes, 3), "Streaming (fixo)", despesa("streaming", "demo-cc-nu-g", R(55.9)), ADMIN.id, { fixo: "demo-fx-stream" });

      const variaveis: [number, string, string, string, number, string][] = [
        [2, "Padaria Pão Quente", "cafe-lanches", "demo-cc-nu-g", 23.5, ADMIN.id],
        [4, "Supermercado Angeloni", "mercado", "demo-cc-sic", 612.4 + mes * 37, PARC.id],
        [7, "Uber", "combustivel-app", "demo-cc-nu-g", 31.2, ADMIN.id],
        [9, "iFood — Japonês", "restaurantes-delivery", "demo-cc-nu-m", 118.9, PARC.id],
        [12, "Farmácia São João", "medico-farmacia", "demo-nu-m", 64.75, PARC.id],
        [14, "Posto Shell", "combustivel-app", "demo-cc-sic", 220, ADMIN.id],
        [16, "Cinema", "lazer-geral", "demo-cc-nu-m", 72, PARC.id],
        [18, "Feira do bairro", "mercado", "demo-mp-g", 86.3, ADMIN.id],
        [21, "Supermercado Angeloni", "mercado", "demo-cc-sic", 398.15, ADMIN.id],
        [23, "iFood — Pizza", "restaurantes-delivery", "demo-cc-nu-g", 89.9, ADMIN.id],
        [26, "Café da esquina", "cafe-lanches", "demo-mp-g", 14, ADMIN.id],
        [27, "Barzinho com amigos", "lazer-geral", "demo-cc-nu-g", 146.5, ADMIN.id],
      ];
      for (const [d, memo, cat, origem, v, autor] of variaveis) {
        if (passou(d)) await lancar(dia(mes, d), memo, despesa(cat, origem, R(v)), autor);
      }

      // Faturas do mês anterior pagas (cartões quitados no vencimento).
      if (mes < 0) {
        await lancar(dia(mes, 2), "Pagamento de fatura", transf("demo-nu-g", "demo-cc-nu-g", R(420 + mes * 15)), ADMIN.id);
        await lancar(dia(mes, 12), "Pagamento de fatura", transf("demo-nu-m", "demo-cc-nu-m", R(260)), PARC.id);
        await lancar(dia(mes, 28), "Pagamento de fatura", transf("demo-sic", "demo-cc-sic", R(1150)), ADMIN.id);
        await lancar(dia(mes, 20), "Aporte na reserva", transf("demo-sic", "demo-reserva", R(800)), PARC.id);
      }
    }

    // Presente pago por mim, metade a Mãe devolve (a-receber).
    await lancar(
      dia(-1, 15),
      "Presente de aniversário do pai",
      montarDespesa({
        despesaAccountId: "despesa:presentes",
        origemAccountId: "demo-cc-nu-g",
        valor: R(380),
        reembolso: { aReceberAccountId: "a_receber:demo-mae", valor: R(190) },
      }),
      ADMIN.id,
    );
    // Passagens da viagem (projeto/tag).
    await lancar(dia(-1, 20), "Passagens aéreas", despesa("lazer-geral", "demo-cc-sic", R(1840)), PARC.id, { tag: "demo-viagem" });

    // Parcelamento: notebook 10x no cartão — 1ª parcela no ledger, demais projetadas.
    const total = R(4990);
    await db.insert(installmentPlans).values({
      id: "demo-plano-notebook",
      description: "Notebook",
      cardAccountId: "demo-cc-nu-g",
      categoryId: "eletronicos",
      totalCents: total,
      count: 10,
      firstDate: dia(-1, 11),
      realizadas: 1,
    });
    await lancar(dia(-1, 11), "Notebook (1/10)", despesa("eletronicos", "demo-cc-nu-g", allocate(total, 10)[0]), ADMIN.id);

    // Saldo inicial anterior aos três meses (conciliação de abertura).
    await db.insert(accounts).values({ id: "ajuste:conciliacao", kind: "ajuste", name: "Ajuste / Abertura" }).onConflictDoNothing();
    for (const [conta, v] of [["demo-nu-g", 3500], ["demo-mp-g", 650], ["demo-nu-m", 2100], ["demo-sic", 900], ["demo-reserva", 12000]] as const) {
      await lancar(dia(-3, 28), "Conciliação / saldo inicial", [
        { accountId: conta, amount: R(v) },
        { accountId: "ajuste:conciliacao", amount: -R(v) },
      ], ADMIN.id);
    }

    // Fila de confirmação: o que um extrato importado deixaria pendente.
    await db.insert(stagingTransactions).values([
      { id: "demo-st1", source: "nubank-fatura", dedupeKey: "demo-st1", accountId: "demo-cc-nu-g", occurredOn: dia(0, Math.max(1, hojeDia - 1)), description: "Amazon Marketplace", amount: -R(159.9), tipo: "compra", suggestedCategoryId: "eletronicos" },
      { id: "demo-st2", source: "nubank-conta", dedupeKey: "demo-st2", accountId: "demo-nu-g", occurredOn: dia(0, Math.max(1, hojeDia - 1)), description: "Pix enviado — Drogasil", amount: -R(47.8), suggestedCategoryId: "medico-farmacia" },
      { id: "demo-st3", source: "nubank-conta", dedupeKey: "demo-st3", accountId: "demo-nu-g", occurredOn: dia(0, hojeDia), description: "Pix recebido — Mãe", amount: R(190) },
    ]);

    console.log(`Demo pronta: ${seq} lançamentos, 2 usuários, ${contas.length} contas.`);
    console.log("Credenciais de teste: ver o cabeçalho de scripts/popular-demo.ts.");
  } finally {
    db.$client.close();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
