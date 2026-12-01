/**
 * Construtores de eventos (partidas dobradas) para o ledger — R7, R9.
 *
 * Mantêm a regra de ouro: NUNCA editar a despesa para modelar reembolso. A
 * despesa entra com o valor CHEIO; um lançamento de a-receber abate (contraparte
 * = conta de ativo). O líquido (comportamento) é o saldo da despesa após o abate.
 *
 * Retornam apenas {accountId, amount} — o `kind` vem da conta no banco. Todo
 * evento aqui fecha em zero (conservação do dinheiro).
 */
import { type Cents } from "./money";

export interface PostingInput {
  readonly accountId: string;
  readonly amount: Cents;
}

export interface DespesaInput {
  readonly despesaAccountId: string;
  /** Conta corrente (débito) ou cartão (crédito) de onde sai o valor cheio. */
  readonly origemAccountId: string;
  readonly valor: Cents;
  /** Rateio / pass-through: parte reembolsável vira a-receber da contraparte. */
  readonly reembolso?: {
    readonly aReceberAccountId: string;
    readonly valor: Cents;
  };
  /** IOF consolidado na compra-mãe, guardado à parte para relatório (R8). */
  readonly iof?: {
    readonly iofAccountId: string;
    readonly valor: Cents;
  };
}

/**
 * Monta uma despesa (com rateio/pass-through e IOF opcionais).
 * - Base: despesa(+cheio) / origem(−cheio).
 * - IOF (R8): a categoria recebe (cheio − iof) e o IOF vai para uma conta à parte
 *   (+iof) — tudo na mesma compra-mãe, mas separável no relatório.
 * - Reembolso R: acresce a-receber(+R) / despesa(−R) → líquida = cheio − R.
 */
export function montarDespesa(input: DespesaInput): PostingInput[] {
  const iof = input.iof && input.iof.valor > 0n ? input.iof.valor : 0n;
  const ps: PostingInput[] = [
    { accountId: input.despesaAccountId, amount: input.valor - iof },
    { accountId: input.origemAccountId, amount: -input.valor },
  ];
  if (iof > 0n) {
    ps.push({ accountId: input.iof!.iofAccountId, amount: iof });
  }
  if (input.reembolso && input.reembolso.valor > 0n) {
    ps.push({ accountId: input.reembolso.aReceberAccountId, amount: input.reembolso.valor });
    ps.push({ accountId: input.despesaAccountId, amount: -input.reembolso.valor });
  }
  return ps;
}

export interface BaixaInput {
  readonly aReceberAccountId: string;
  readonly perdaAccountId: string;
  readonly valor: Cents;
}

/**
 * Baixa de a-receber: desistir de cobrar transforma o recebível em despesa
 * (perda). perda(+V) / a-receber(−V). Manual — o usuário decide quando desistir.
 */
export function montarBaixa(input: BaixaInput): PostingInput[] {
  return [
    { accountId: input.perdaAccountId, amount: input.valor },
    { accountId: input.aReceberAccountId, amount: -input.valor },
  ];
}

export interface ReembolsoInput {
  /** Destino do dinheiro recebido: conta corrente ou cartão (R9). */
  readonly destinoAccountId: string;
  readonly aReceberAccountId: string;
  readonly valor: Cents;
}

export interface AjusteInput {
  readonly contaAccountId: string;
  readonly ajusteAccountId: string;
  /** Delta com sinal: quanto somar à conta para bater com o banco (real − derivado). */
  readonly delta: Cents;
}

/**
 * Ajuste de conciliação / saldo inicial (I3): conta(+delta) / ajuste(−delta).
 * Faz o saldo derivado igualar o real do banco. A primeira conciliação (a partir
 * de zero) é o saldo inicial da conta. Append-only — nunca edita lançamentos.
 */
export function montarAjuste(input: AjusteInput): PostingInput[] {
  return [
    { accountId: input.contaAccountId, amount: input.delta },
    { accountId: input.ajusteAccountId, amount: -input.delta },
  ];
}

/** Liquidação de a-receber: destino(+R) / a-receber(−R). */
export function montarReembolso(input: ReembolsoInput): PostingInput[] {
  return [
    { accountId: input.destinoAccountId, amount: input.valor },
    { accountId: input.aReceberAccountId, amount: -input.valor },
  ];
}

export interface TransferenciaInput {
  readonly deAccountId: string;
  readonly paraAccountId: string;
  readonly valor: Cents;
}

/**
 * Transferência genérica: para(+V) / de(−V). Cobre pagamento de fatura
 * (de=conta, para=cartão → reduz a dívida) e aporte (de=conta, para=investimento).
 */
export function montarTransferencia(input: TransferenciaInput): PostingInput[] {
  return [
    { accountId: input.paraAccountId, amount: input.valor },
    { accountId: input.deAccountId, amount: -input.valor },
  ];
}
