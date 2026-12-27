/**
 * Ingestão: staging + fila de confirmação (I7/I8/S12).
 *
 * Nada entra no ledger sem confirmação; reimportar o mesmo arquivo não
 * duplica (dedupeKey único).
 */
import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { accounts, installmentPlans, stagingTransactions } from "@/db/schema";
import type { Cents } from "@/domain/money";
import { montarDespesa, montarTransferencia } from "@/domain/entries";
import type { RawTransaction } from "@/ingestion/parser";
import type { ParsedFile } from "@/ingestion/parsers";
import { recordEntry } from "./entries";
import {
  categoriaFolhaAtiva,
  ensureExpenseAccountForCategory,
  ensureIofAccount,
} from "./catalog";
import { casarParcelaFaturada } from "./installments";
import {
  coincidenciasDeFixo,
  getRecurringExpense,
  recurringComStatusMes,
  type CoincidenciaFixo,
} from "./recurring";

/**
 * Fontes das linhas PROPOSTAS por um agente via MCP: conta corrente
 * segue a lógica de extrato bancário (sinal decide saída/entrada); cartão
 * segue a de fatura (compras).
 */
export const FONTE_AGENTE_CONTA = "agente-conta";
export const FONTE_AGENTE_CARTAO = "agente-cartao";

/** Contas ativas de um tipo cuja instituição bate (ignorando caixa/espaços). */
async function contasDaInstituicao(kind: "corrente" | "cartao", institution: string | null) {
  if (!institution) return [];
  return db
    .select({ id: accounts.id })
    .from(accounts)
    .where(
      and(
        eq(accounts.kind, kind),
        eq(accounts.archived, false),
        sql`lower(trim(${accounts.institution})) = lower(trim(${institution}))`,
      ),
    );
}

/**
 * Decide a conta que recebe um extrato importado. Escolhida pelo
 * usuário: precisa ser do tipo do arquivo. Automática (sem escolha):
 * só se houver UMA conta daquele banco e tipo — com várias (uma por titular,
 * conjunta…) não adivinha.
 */
export async function resolverContaDoExtrato(
  parsed: Pick<ParsedFile, "kind" | "institution">,
  contaId?: string,
): Promise<{ accountId: string } | { error: string }> {
  if (contaId) {
    const [c] = await db
      .select({ kind: accounts.kind, archived: accounts.archived })
      .from(accounts)
      .where(eq(accounts.id, contaId));
    if (!c || c.archived || c.kind !== parsed.kind) {
      return {
        error:
          parsed.kind === "cartao"
            ? "Este arquivo é de fatura de cartão — escolha um cartão."
            : "Este arquivo é de extrato de conta — escolha uma conta corrente.",
      };
    }
    return { accountId: contaId };
  }
  const candidatas = await contasDaInstituicao(parsed.kind, parsed.institution);
  if (candidatas.length === 1) return { accountId: candidatas[0].id };
  return {
    error:
      candidatas.length === 0
        ? `Nenhuma ${parsed.kind === "cartao" ? "conta de cartão" : "conta corrente"} do ${parsed.institution} cadastrada.`
        : `Há mais de uma conta do ${parsed.institution} — escolha qual recebe o arquivo.`,
  };
}

/**
 * Grava lançamentos parseados no staging; dedup por dedupeKey (I8).
 * Retorna os NOVOS (id + descrição) — insumo para a sugestão da IA.
 */
export async function stageTransactions(
  source: string,
  accountId: string,
  txs: readonly RawTransaction[],
): Promise<{ id: string; description: string }[]> {
  if (txs.length === 0) return [];
  const values = txs.map((t) => ({
    id: crypto.randomUUID(),
    source,
    // Prefixo da conta: o mesmo banco pode ter várias contas (titulares
    // diferentes) com linhas idênticas na fatura — não podem colidir (I8).
    dedupeKey: `${accountId}:${t.dedupeKey}`,
    accountId,
    occurredOn: t.date,
    description: t.description,
    amount: t.amount,
    tipo: t.tipo ?? null,
    installmentNumero: t.installment?.numero ?? null,
    installmentTotal: t.installment?.total ?? null,
  }));
  return db
    .insert(stagingTransactions)
    .values(values)
    .onConflictDoNothing({ target: stagingTransactions.dedupeKey })
    .returning({
      id: stagingTransactions.id,
      description: stagingTransactions.description,
    });
}

/** Grava a sugestão de categoria da IA — a decisão continua humana (I7). */
export async function setSuggestedCategory(
  stagingId: string,
  categoryId: string,
): Promise<void> {
  await db
    .update(stagingTransactions)
    .set({ suggestedCategoryId: categoryId })
    .where(eq(stagingTransactions.id, stagingId));
}

export async function listPendingStaging() {
  return db
    .select()
    .from(stagingTransactions)
    .where(eq(stagingTransactions.status, "pending"))
    .orderBy(stagingTransactions.occurredOn);
}

export type PendenteComFixo = Awaited<ReturnType<typeof listPendingStaging>>[number] & {
  coincidenciasFixo: CoincidenciaFixo[];
};

/** Fila de confirmação com o cruzamento contra fixos da mesma conta. */
export async function listPendingStagingComFixos(): Promise<PendenteComFixo[]> {
  const pendentes = await listPendingStaging();
  return Promise.all(
    pendentes.map(async (p) => ({
      ...p,
      coincidenciasFixo: await coincidenciasDeFixo({
        accountId: p.accountId,
        amount: p.amount,
        occurredOn: p.occurredOn,
      }),
    })),
  );
}

export async function countPendingStaging(): Promise<number> {
  const rows = await db
    .select({ n: sql<string>`count(*)` })
    .from(stagingTransactions)
    .where(eq(stagingTransactions.status, "pending"));
  return Number(rows[0]?.n ?? "0");
}

export async function discardStaging(id: string): Promise<void> {
  await db
    .update(stagingTransactions)
    .set({ status: "discarded" })
    .where(eq(stagingTransactions.id, id));
}

/**
 * Confirma um lançamento do staging para o ledger (I7). Mapeia para partidas
 * dobradas conforme fonte/tipo/sinal. Despesas exigem categoria.
 * Gravação no ledger + marcação do staging na MESMA transação.
 */
export async function confirmStaging(
  id: string,
  categoryId?: string,
  autor?: string,
  recurringExpenseId?: string,
): Promise<{ error?: string }> {
  const s = (
    await db.select().from(stagingTransactions).where(eq(stagingTransactions.id, id))
  )[0];
  if (!s || s.status !== "pending") return { error: "Lançamento não está pendente" };

  let categoria = categoryId;
  let fixoId: string | undefined;
  if (recurringExpenseId) {
    if (s.amount >= 0n) return { error: "Só despesas podem ser vinculadas a um fixo" };
    if (
      s.tipo === "pagamento" ||
      s.tipo === "iof" ||
      /pagamento de fatura/i.test(s.description)
    ) {
      return { error: "Esta linha não pode ser vinculada a um fixo" };
    }
    const fixo = await getRecurringExpense(recurringExpenseId);
    if (!fixo || !fixo.active) return { error: "Fixo inválido ou arquivado" };
    if (fixo.accountId !== s.accountId) return { error: "O fixo é de outra conta" };
    const doMes = await recurringComStatusMes(s.occurredOn);
    const status = doMes.find((f) => f.id === fixo.id);
    if (status && !status.vigenteNoMes) return { error: "Este fixo ainda não vale neste mês" };
    if (status?.lancado) {
      return { error: "Este fixo já foi lançado neste mês — descarte a linha se for duplicata" };
    }
    categoria ??= fixo.categoryId;
    fixoId = fixo.id;
  }

  if (categoria && !(await categoriaFolhaAtiva(categoria))) {
    return { error: "Categoria inválida" };
  }
  categoryId = categoria;

  const abs = s.amount < 0n ? -s.amount : s.amount;
  let postings: { accountId: string; amount: Cents }[];
  let memo = s.description;
  /** Plano cuja parcela está sendo faturada — avança `realizadas`. */
  let plano: { id: string; numero: number } | undefined;

  // Fontes de CONTA (extrato bancário): Nubank e Sicredi. Fatura cai no else.
  if (s.source === "nubank-conta" || s.source === "sicredi" || s.source === FONTE_AGENTE_CONTA) {
    if (s.amount < 0n) {
      if (/pagamento de fatura/i.test(s.description)) {
        // Cartão do MESMO banco da conta. Vários (titulares diferentes): não
        // adivinha — o pagamento é lançado em Faturas e esta linha descartada.
        const [conta] = await db
          .select({ institution: accounts.institution })
          .from(accounts)
          .where(eq(accounts.id, s.accountId));
        const cartoes = await contasDaInstituicao("cartao", conta?.institution ?? null);
        if (cartoes.length !== 1) {
          return {
            error: "Não sei qual cartão foi pago — registre em Faturas e descarte esta linha.",
          };
        }
        postings = montarTransferencia({
          deAccountId: s.accountId,
          paraAccountId: cartoes[0].id,
          valor: abs,
        });
      } else {
        if (!categoryId) return { error: "Escolha a categoria" };
        const despesaAccountId = await ensureExpenseAccountForCategory(categoryId);
        postings = montarDespesa({ despesaAccountId, origemAccountId: s.accountId, valor: abs });
      }
    } else {
      // Entrada na conta → renda (pode ser reembolso; ajuste manual depois).
      postings = montarTransferencia({
        deAccountId: "renda",
        paraAccountId: s.accountId,
        valor: abs,
      });
    }
  } else {
    // nubank-fatura (cartão)
    if (s.tipo === "pagamento") {
      return { error: "Pagamento da fatura entra pelo extrato da conta — descarte aqui." };
    }
    if (s.tipo === "iof") {
      const iofId = await ensureIofAccount();
      postings = montarDespesa({ despesaAccountId: iofId, origemAccountId: s.accountId, valor: abs });
    } else {
      let categoriaParcela = categoryId;
      if (s.installmentNumero && s.installmentTotal) {
        const casado = await casarParcelaFaturada({
          cardAccountId: s.accountId,
          numero: s.installmentNumero,
          total: s.installmentTotal,
          valor: abs,
        });
        if (casado?.status === "ja-realizada") {
          // Humano decide (I7): mesma parcela já no ledger via plano manual.
          return { error: "Parcela já lançada pelo plano de parcelamento — descarte aqui." };
        }
        if (casado) {
          plano = { id: casado.id, numero: s.installmentNumero };
          categoriaParcela ??= casado.categoryId; // R1b: a parcela herda a categoria do pai.
        }
        memo = `${s.description} (${s.installmentNumero}/${s.installmentTotal})`;
      }
      if (!categoriaParcela) return { error: "Escolha a categoria" };
      const despesaAccountId = await ensureExpenseAccountForCategory(categoriaParcela);
      postings = montarDespesa({ despesaAccountId, origemAccountId: s.accountId, valor: abs });
    }
  }

  return db.transaction(async (tx) => {
    // Reivindica o staging ANTES de gravar: dois cliques/abas simultâneos não
    // passam os dois pela checagem de "pending" e não lançam em dobro.
    const [claimed] = await tx
      .update(stagingTransactions)
      .set({ status: "confirmed" })
      .where(and(eq(stagingTransactions.id, id), eq(stagingTransactions.status, "pending")))
      .returning({ id: stagingTransactions.id });
    if (!claimed) return { error: "Lançamento não está pendente" };

    const entryId = await recordEntry(
      {
        occurredOn: s.occurredOn,
        memo,
        postings,
        createdBy: autor,
        recurringExpenseId: fixoId,
      },
      tx,
    );
    await tx
      .update(stagingTransactions)
      .set({ ledgerEntryId: entryId })
      .where(eq(stagingTransactions.id, id));
    if (plano) {
      await tx
        .update(installmentPlans)
        .set({ realizadas: sql`max(${installmentPlans.realizadas}, ${plano.numero})` })
        .where(eq(installmentPlans.id, plano.id));
    }
    return {};
  });
}

