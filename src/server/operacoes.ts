/**
 * Operações de escrita do sistema — os "casos de uso" (atualização
 * 2026-12). Uma única implementação para os dois portões de entrada:
 * Server Actions (telas) e o servidor MCP (agentes).
 *
 * Recebem valores JÁ tipados (centavos `bigint`, datas civis) e o autor; fazem
 * TODA a validação de regra de negócio (tipos de conta, categoria folha, limites)
 * porque nenhum chamador é confiável — POST de Server Action é forjável e o
 * agente pode errar. Erros de regra voltam como `{ error }`; falhas reais propagam.
 */
import "server-only";
import { hoje, mesInicioValido } from "@/domain/dates";
import {
  montarDespesa,
  montarReembolso,
  montarTransferencia,
} from "@/domain/entries";
import type { Cents } from "@/domain/money";
import { parseFile } from "@/ingestion/parsers";
import {
  categoriaFolhaAtiva,
  contaAtivaDoTipo,
  ensureExpenseAccountForCategory,
  ensureIofAccount,
  toSlug,
} from "./catalog";
import {
  createRecurringExpense,
  getRecurringExpense,
  registrarOcorrenciaFixo,
  setRecurringActive,
  updateRecurringExpense,
  type RecurringInput,
} from "./recurring";
import type { AmountKind } from "@/domain/recurring";
import { recordEntry } from "./entries";
import { createInstallmentPlan, ParcelamentoInvalidoError } from "./installments";
import { ensureReceivableAccount } from "./receivables";
import { registrarConciliacao } from "./reconciliation";
import {
  FONTE_AGENTE_CARTAO,
  FONTE_AGENTE_CONTA,
  resolverContaDoExtrato,
  setSuggestedCategory,
  stageTransactions,
} from "./staging";
import { db } from "@/db/client";
import { accounts, tags } from "@/db/schema";
import { eq } from "drizzle-orm";
import { attachTagsToEntry } from "./tags";

export type Resultado<T = { entryId: string }> = { error: string } | ({ ok: true } & T);

const MAX_PARCELAS = 99;

/** Lançamento de despesa, com rateio/reembolso, IOF (R8), parcelamento (R1b) e tags. */
export async function lancarDespesa(
  input: {
    valor: Cents;
    data: Date;
    contaId: string;
    categoriaId: string;
    descricao?: string;
    /** Rateio/pass-through: quanto a contraparte vai devolver. */
    contraparteId?: string;
    reembolsavel?: Cents;
    iof?: Cents;
    parcelas?: number;
    tagIds?: string[];
  },
  autor: string,
): Promise<Resultado<{ entryId?: string }>> {
  if (input.valor <= 0n) return { error: "O valor deve ser positivo" };
  if (!(await contaAtivaDoTipo(input.contaId, ["corrente", "cartao"]))) {
    return { error: "Conta de origem inválida" };
  }
  if (!(await categoriaFolhaAtiva(input.categoriaId))) return { error: "Categoria inválida" };

  const parcelas = input.parcelas ?? 1;
  if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > MAX_PARCELAS) {
    return { error: "Número de parcelas inválido" };
  }

  // Parcelamento (R1b): só no crédito; grava a 1ª parcela e projeta as demais.
  if (parcelas >= 2) {
    if (input.contraparteId) return { error: "Rateio com parcelamento ainda não é suportado" };
    try {
      await createInstallmentPlan({
        description: input.descricao,
        cardAccountId: input.contaId,
        categoryId: input.categoriaId,
        total: input.valor,
        count: parcelas,
        firstDate: input.data,
        autor,
      });
    } catch (e) {
      if (e instanceof ParcelamentoInvalidoError) return { error: e.message };
      throw e;
    }
    return { ok: true };
  }

  let reembolso: { aReceberAccountId: string; valor: Cents } | undefined;
  if (input.contraparteId && input.reembolsavel != null) {
    if (input.reembolsavel <= 0n) return { error: "Reembolso: o valor deve ser positivo" };
    if (input.reembolsavel > input.valor) return { error: "Reembolso maior que o valor da despesa" };
    reembolso = {
      aReceberAccountId: await ensureReceivableAccount(input.contraparteId),
      valor: input.reembolsavel,
    };
  }

  let iof: { iofAccountId: string; valor: Cents } | undefined;
  if (input.iof != null) {
    if (input.iof <= 0n) return { error: "IOF: o valor deve ser positivo" };
    if (input.iof >= input.valor) return { error: "IOF maior ou igual ao valor da despesa" };
    iof = { iofAccountId: await ensureIofAccount(), valor: input.iof };
  }

  const postings = montarDespesa({
    despesaAccountId: await ensureExpenseAccountForCategory(input.categoriaId),
    origemAccountId: input.contaId,
    valor: input.valor,
    reembolso,
    iof,
  });
  const entryId = await recordEntry({
    occurredOn: input.data,
    memo: input.descricao || undefined,
    createdBy: autor,
    postings,
  });
  await attachTagsToEntry(entryId, input.tagIds ?? []);
  return { ok: true, entryId };
}

/** Renda como fluxo real: renda → conta corrente. */
export async function registrarRenda(
  input: { contaId: string; valor: Cents; descricao?: string; data?: Date },
  autor: string,
): Promise<Resultado> {
  if (input.valor <= 0n) return { error: "O valor deve ser positivo" };
  if (!(await contaAtivaDoTipo(input.contaId, ["corrente"]))) return { error: "Conta inválida" };
  const entryId = await recordEntry({
    occurredOn: input.data ?? hoje(),
    memo: input.descricao || "Renda",
    createdBy: autor,
    postings: montarTransferencia({ deAccountId: "renda", paraAccountId: input.contaId, valor: input.valor }),
  });
  return { ok: true, entryId };
}

/** Aporte (S13, I6): transferência conta → investimento, nunca despesa. */
export async function registrarAporte(
  input: { contaId: string; investimentoId: string; valor: Cents; data?: Date },
  autor: string,
): Promise<Resultado> {
  if (input.valor <= 0n) return { error: "O valor deve ser positivo" };
  if (!(await contaAtivaDoTipo(input.contaId, ["corrente"]))) {
    return { error: "Conta de origem inválida" };
  }
  if (!(await contaAtivaDoTipo(input.investimentoId, ["investimento"]))) {
    return { error: "Investimento inválido" };
  }
  const entryId = await recordEntry({
    occurredOn: input.data ?? hoje(),
    memo: "Aporte",
    createdBy: autor,
    postings: montarTransferencia({
      deAccountId: input.contaId,
      paraAccountId: input.investimentoId,
      valor: input.valor,
    }),
  });
  return { ok: true, entryId };
}

/** Pagamento de fatura (S9): transferência conta → cartão (reduz a dívida). */
export async function pagarFatura(
  input: { cartaoId: string; contaId: string; valor: Cents; data?: Date },
  autor: string,
): Promise<Resultado> {
  if (input.valor <= 0n) return { error: "O valor deve ser positivo" };
  if (!(await contaAtivaDoTipo(input.cartaoId, ["cartao"]))) return { error: "Cartão inválido" };
  if (!(await contaAtivaDoTipo(input.contaId, ["corrente"]))) {
    return { error: "Conta de origem inválida" };
  }
  const entryId = await recordEntry({
    occurredOn: input.data ?? hoje(),
    memo: "Pagamento de fatura",
    createdBy: autor,
    postings: montarTransferencia({
      deAccountId: input.contaId,
      paraAccountId: input.cartaoId,
      valor: input.valor,
    }),
  });
  return { ok: true, entryId };
}

/** Reembolso recebido de uma contraparte (R9): entra na conta ou abate o cartão. */
export async function registrarReembolso(
  input: { contraparteId: string; destinoId: string; valor: Cents; data?: Date },
  autor: string,
): Promise<Resultado> {
  if (input.valor <= 0n) return { error: "O valor deve ser positivo" };
  if (!(await contaAtivaDoTipo(input.destinoId, ["corrente", "cartao"]))) {
    return { error: "Destino inválido" };
  }
  const entryId = await recordEntry({
    occurredOn: input.data ?? hoje(),
    memo: "Reembolso recebido",
    createdBy: autor,
    postings: montarReembolso({
      destinoAccountId: input.destinoId,
      aReceberAccountId: await ensureReceivableAccount(input.contraparteId),
      valor: input.valor,
    }),
  });
  return { ok: true, entryId };
}

/**
 * Conciliação (I3): informa o saldo REAL do banco; a divergência vira ajuste
 * auditável. Só contas com saldo real (corrente/investimento).
 */
export async function conciliarConta(
  input: { contaId: string; saldoReal: Cents },
  autor: string,
): Promise<Resultado<{ ajuste: Cents }>> {
  if (!(await contaAtivaDoTipo(input.contaId, ["corrente", "investimento"]))) {
    return { error: "Só contas correntes e investimentos são conciliadas" };
  }
  const ajuste = await registrarConciliacao(input.contaId, input.saldoReal, autor);
  return { ok: true, ajuste };
}

/** Limite do conteúdo de um extrato importado. */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/**
 * Importa um extrato (OFX/CSV) para a fila de confirmação (S12, I7, I8): o
 * parser é determinístico (I1) e a reimportação não duplica.
 */
export async function importarExtrato(input: {
  conteudo: string;
  contaId?: string;
}): Promise<Resultado<{ fonte: string; contaId: string; novos: number; total: number }>> {
  if (input.conteudo.length > MAX_IMPORT_BYTES) {
    return { error: "Arquivo maior que 5 MB — não parece um extrato/fatura" };
  }
  const parsed = parseFile(input.conteudo);
  if (!parsed) {
    return { error: "Formato não reconhecido (esperado OFX/CSV do Nubank ou OFX do Sicredi)" };
  }
  const destino = await resolverContaDoExtrato(parsed, input.contaId);
  if ("error" in destino) return { error: destino.error };
  const novos = await stageTransactions(parsed.source, destino.accountId, parsed.txs);
  return {
    ok: true,
    fonte: parsed.source,
    contaId: destino.accountId,
    novos: novos.length,
    total: parsed.txs.length,
  };
}

/**
 * Um agente PROPÕE um lançamento que encontrou (e-mail de compra, notificação
 * de Pix…). Não toca saldo: entra na fila de confirmação (I7) e um humano
 * confirma em /confirmar. `chaveExterna` (ex.: id da mensagem) garante que
 * propor de novo não duplica (I8). Arquivo de extrato? Use `importarExtrato`,
 * cujo parser é determinístico (I1).
 */
export async function proporLancamento(input: {
  contaId: string;
  data: Date;
  descricao: string;
  /** Centavos com sinal: negativo = saída/compra, positivo = entrada. */
  valor: Cents;
  chaveExterna: string;
  categoriaSugeridaId?: string;
  parcela?: { numero: number; total: number };
}): Promise<Resultado<{ id?: string; duplicado: boolean }>> {
  if (input.valor === 0n) return { error: "Valor não pode ser zero" };
  const [conta] = await db
    .select({ kind: accounts.kind, archived: accounts.archived })
    .from(accounts)
    .where(eq(accounts.id, input.contaId));
  if (!conta || conta.archived || (conta.kind !== "corrente" && conta.kind !== "cartao")) {
    return { error: "Conta inválida: use uma conta corrente ou cartão ativo" };
  }
  if (conta.kind === "cartao" && input.valor > 0n) {
    return { error: "No cartão só entram compras (valor negativo). Pagamento de fatura: pagar_fatura." };
  }
  if (input.categoriaSugeridaId && !(await categoriaFolhaAtiva(input.categoriaSugeridaId))) {
    return { error: "Categoria sugerida inválida" };
  }
  if (input.parcela) {
    const { numero, total } = input.parcela;
    if (!Number.isInteger(numero) || !Number.isInteger(total) || numero < 1 || total < 2 || numero > total) {
      return { error: "Parcela inválida" };
    }
  }

  const [novo] = await stageTransactions(
    conta.kind === "cartao" ? FONTE_AGENTE_CARTAO : FONTE_AGENTE_CONTA,
    input.contaId,
    [
      {
        dedupeKey: `agente:${input.chaveExterna}`,
        date: input.data,
        description: input.descricao,
        amount: input.valor,
        tipo: conta.kind === "cartao" ? "compra" : undefined,
        installment: input.parcela,
      },
    ],
  );
  if (!novo) return { ok: true, duplicado: true };
  if (input.categoriaSugeridaId) await setSuggestedCategory(novo.id, input.categoriaSugeridaId);
  return { ok: true, id: novo.id, duplicado: false };
}

type FixoCampos = {
  descricao: string;
  categoriaId: string;
  contaId: string;
  valor: Cents;
  tipoValor?: AmountKind;
  diaPrevisto?: number | null;
  observacao?: string | null;
  inicio?: string | null;
};

function validarCamposFixo(input: FixoCampos): string | null {
  if (input.valor <= 0n) return "O valor deve ser positivo";
  if (input.tipoValor && input.tipoValor !== "exato" && input.tipoValor !== "estimado") {
    return "Tipo de valor inválido";
  }
  if (input.diaPrevisto != null && (!Number.isInteger(input.diaPrevisto) || input.diaPrevisto < 1 || input.diaPrevisto > 31)) {
    return "Dia previsto deve estar entre 1 e 31";
  }
  if (input.inicio && !mesInicioValido(input.inicio)) return "Mês de início inválido (use AAAA-MM)";
  return null;
}

function paraRecurringInput(input: FixoCampos): RecurringInput {
  return {
    description: input.descricao,
    categoryId: input.categoriaId,
    accountId: input.contaId,
    amount: input.valor,
    amountKind: input.tipoValor ?? "exato",
    dueDay: input.diaPrevisto ?? null,
    note: input.observacao?.trim() ? input.observacao.trim() : null,
    startsAt: input.inicio || null,
  };
}

/** Fixo recorrente (R6): assinatura/conta que cai todo mês. */
export async function criarFixo(input: FixoCampos): Promise<Resultado<{ id: string }>> {
  const invalido = validarCamposFixo(input);
  if (invalido) return { error: invalido };
  if (!(await contaAtivaDoTipo(input.contaId, ["corrente", "cartao"]))) return { error: "Conta inválida" };
  if (!(await categoriaFolhaAtiva(input.categoriaId))) return { error: "Categoria inválida" };
  const id = await createRecurringExpense(paraRecurringInput(input));
  return { ok: true, id };
}

/** Edita um fixo existente. Não mexe no histórico do ledger. */
export async function editarFixo(id: string, input: FixoCampos): Promise<Resultado<object>> {
  const atual = await getRecurringExpense(id);
  if (!atual) return { error: "Fixo inexistente" };
  const invalido = validarCamposFixo(input);
  if (invalido) return { error: invalido };
  if (!(await contaAtivaDoTipo(input.contaId, ["corrente", "cartao"]))) return { error: "Conta inválida" };
  if (!(await categoriaFolhaAtiva(input.categoriaId))) return { error: "Categoria inválida" };
  await updateRecurringExpense(id, paraRecurringInput(input));
  return { ok: true };
}

/** Arquiva ou restaura um fixo (`active`), sem apagar o vínculo no ledger. */
export async function arquivarFixo(id: string, arquivar = true): Promise<Resultado<object>> {
  const atual = await getRecurringExpense(id);
  if (!atual) return { error: "Fixo inexistente" };
  await setRecurringActive(id, !arquivar);
  return { ok: true };
}

/** Lança o fixo do mês, opcionalmente com o valor real faturado. */
export async function lancarFixoDoMes(
  fixoId: string,
  autor: string,
  valorFaturado?: Cents,
): Promise<Resultado<{ jaLancado: boolean; previsto: Cents; faturado: Cents; diferenca: Cents }>> {
  const r = await registrarOcorrenciaFixo(fixoId, autor, valorFaturado);
  if ("error" in r) return r;
  return r;
}

/** Projeto/Tag: cria pelo nome (slug como id); idempotente. */
export async function criarProjeto(nome: string): Promise<Resultado<{ id: string }>> {
  const name = nome.trim();
  if (!name) return { error: "Informe o nome" };
  const id = toSlug(name);
  if (!id) return { error: "Nome inválido" };
  await db.insert(tags).values({ id, name }).onConflictDoNothing();
  return { ok: true, id };
}
