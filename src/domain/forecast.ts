/**
 * Previsão do mês / piso fixo (R6 → S2).
 *
 * No dia 27 (recebimento) a pergunta é: do que ainda vai sair, quanto "já tem dono"
 * e quanto sobra "livre para o variável".
 *
 * - **Já tem dono (R6)** = fixos recorrentes ainda não lançados + parcelas do mês.
 * - **Livre para o variável** = livre de verdade − fixos pendentes. NÃO subtraímos
 *   as parcelas do mês de novo: elas já estão refletidas no "livre" (via R3/R4),
 *   então abatê-las aqui seria dupla contagem. Parcelas do mês entram só no R6
 *   como visão informativa do piso.
 */
import { type Cents } from "./money";

export interface PrevisaoInput {
  readonly livre: Cents;
  /** Fixos recorrentes do mês ainda NÃO lançados (não refletidos no saldo). */
  readonly fixosPendentes: Cents;
  /** Parcelas projetadas com vencimento no mês corrente (informativo). */
  readonly parcelasDoMes: Cents;
}

/** R6 — piso do mês: o que já tem dono. */
export function jaTemDono(p: PrevisaoInput): Cents {
  return p.fixosPendentes + p.parcelasDoMes;
}

/** O que resta para gastos variáveis, sem dupla contagem. */
export function livreParaOVariavel(p: PrevisaoInput): Cents {
  return p.livre - p.fixosPendentes;
}
