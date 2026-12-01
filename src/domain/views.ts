/**
 * Visões derivadas (não são tabelas) — R3, R5.
 *
 * Saldos e o "livre de verdade" são SEMPRE recomputados do ledger (I3/D1),
 * nunca guardados. Investimento fica de fora do "livre" (R5, I6).
 */
import { type Cents, ZERO } from "./money";
import { type LedgerEntry, balanceByKind } from "./ledger";

/**
 * R3 — Dívida de cartão em aberto. As contas de cartão (passivo) têm saldo
 * normal negativo na convenção débito-positivo; a dívida é o valor positivo.
 */
export function dividaDeCartao(entries: readonly LedgerEntry[]): Cents {
  return -balanceByKind(entries, "cartao");
}

/** Σ dos saldos das contas correntes. */
export function saldoContasCorrentes(entries: readonly LedgerEntry[]): Cents {
  return balanceByKind(entries, "corrente");
}

/**
 * R5 — "Livre de verdade" = Σ contas correntes − dívida de cartão (R3)
 * − parcelas futuras comprometidas (R4). Investimento fora.
 *
 * R4 vem das PROJEÇÕES do plano de parcelamento, não do ledger —
 * por isso entra como argumento, já calculado pela camada de projeção.
 */
export function livreDeVerdade(
  entries: readonly LedgerEntry[],
  parcelasFuturasComprometidas: Cents = ZERO,
): Cents {
  return (
    saldoContasCorrentes(entries) -
    dividaDeCartao(entries) -
    parcelasFuturasComprometidas
  );
}

// --- Espelho dos eixos (S4) ---

export type EixoValor = "necessidade" | "superfluo";
export type EixoTempo = "fixo" | "variavel";

/** Gasto (líquido — R7) de uma categoria, com seus dois eixos. */
export interface GastoCategoria {
  readonly valor: EixoValor | null;
  readonly tempo: EixoTempo | null;
  readonly total: Cents;
}

/** Somatórios por eixo (S4). Percentuais ficam na borda de apresentação. */
export interface Espelho {
  readonly total: Cents;
  readonly necessidade: Cents;
  readonly superfluo: Cents;
  readonly fixo: Cents;
  readonly variavel: Cents;
}

/**
 * S4 — agrega o gasto por categoria nos DOIS eixos ortogonais:
 * valor (necessidade/supérfluo) e tempo (fixo/variável).
 */
export function espelhoEixos(itens: readonly GastoCategoria[]): Espelho {
  let necessidade = ZERO;
  let superfluo = ZERO;
  let fixo = ZERO;
  let variavel = ZERO;
  let total = ZERO;

  for (const i of itens) {
    total += i.total;
    if (i.valor === "necessidade") necessidade += i.total;
    else if (i.valor === "superfluo") superfluo += i.total;
    if (i.tempo === "fixo") fixo += i.total;
    else if (i.tempo === "variavel") variavel += i.total;
  }

  return { total, necessidade, superfluo, fixo, variavel };
}
