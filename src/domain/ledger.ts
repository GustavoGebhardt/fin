/**
 * Ledger de partidas dobradas, append-only.
 *
 * Convenção de sinais: **débito positivo**.
 *  - Contas de natureza devedora (ativo, despesa): saldo normal é positivo.
 *  - Contas de natureza credora (passivo): saldo normal é negativo neste espaço
 *    de sinais (a dívida é exibida invertendo o sinal — ver `dividaDeCartao`).
 *
 * Invariante do ledger: em todo evento balanceado, a soma dos `amount` = 0
 * (conservação do dinheiro). Saldo de uma conta = Σ dos `amount` dos seus
 * lançamentos (R2). Nada é editado; correção entra como lançamento de reversão.
 */
import { type Cents, ZERO, sum } from "./money";

export type AccountKind =
  | "corrente" // ativo (conta corrente)
  | "cartao" // passivo (fatura/dívida)
  | "investimento" // ativo (aportes)
  | "despesa" // resultado (comportamento — gasto)
  | "renda" // resultado (entrada: salário etc.)
  | "a_receber" // ativo (reembolso de contraparte)
  | "ajuste"; // abertura/conciliação (equity) — saldo inicial e ajustes vs banco

/** Um lançamento contábil (posting). Unidade atômica do ledger. */
export interface Posting {
  readonly accountId: string;
  readonly kind: AccountKind;
  /** Centavos com sinal (débito positivo). */
  readonly amount: Cents;
}

/** Um evento: conjunto de lançamentos que precisa fechar em zero. */
export interface LedgerEntry {
  readonly id: string;
  /** Data da compra/ocorrência (data de comportamento — Pergunta A). */
  readonly occurredOn: Date;
  readonly postings: readonly Posting[];
  readonly memo?: string;
  /** Presente se este evento é o estorno de outro. */
  readonly reversalOfEntryId?: string;
}

export class UnbalancedEntryError extends Error {
  constructor(public readonly total: Cents) {
    super(`Lançamento não balanceado: soma dos postings = ${total} (deveria ser 0)`);
    this.name = "UnbalancedEntryError";
  }
}

/** Garante que um evento fecha em zero. Lança se não fechar (I2/I3). */
export function assertBalanced(entry: LedgerEntry): void {
  const total = sum(entry.postings.map((p) => p.amount));
  if (total !== ZERO) throw new UnbalancedEntryError(total);
}

/** Saldo de uma conta = Σ dos amounts dos seus lançamentos (R2). */
export function accountBalance(
  entries: readonly LedgerEntry[],
  accountId: string,
): Cents {
  return sum(
    entries.flatMap((e) =>
      e.postings.filter((p) => p.accountId === accountId).map((p) => p.amount),
    ),
  );
}

/** Soma dos saldos de todas as contas de um tipo. */
export function balanceByKind(
  entries: readonly LedgerEntry[],
  kind: AccountKind,
): Cents {
  return sum(
    entries.flatMap((e) =>
      e.postings.filter((p) => p.kind === kind).map((p) => p.amount),
    ),
  );
}
