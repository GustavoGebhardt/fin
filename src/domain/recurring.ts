/**
 * Regras puras dos fixos recorrentes: início no mês, proximidade de valor
 * (casar extrato com o previsto) e diferença previsto × faturado.
 */
import { mesCivil, mesInicioValido } from "./dates";
import type { Cents } from "./money";

export type AmountKind = "exato" | "estimado";

/** O fixo já vale no mês de `ref`? Sem `startsAt`, vale sempre. */
export function fixoVigenteNoMes(startsAt: string | null | undefined, ref: Date): boolean {
  if (!startsAt) return true;
  if (!mesInicioValido(startsAt)) return false;
  return startsAt <= mesCivil(ref);
}

export type ProximidadeValor = "igual" | "proximo";

/**
 * Compara o valor absoluto da linha importada com o previsto do fixo.
 * Igual = mesmos centavos. Próximo = até 5% ou R$ 5,00 (o que for maior na prática
 * via o OU), para contas de valor variável.
 */
export function proximidadeDeValor(a: Cents, b: Cents): ProximidadeValor | null {
  const aa = a < 0n ? -a : a;
  const bb = b < 0n ? -b : b;
  if (aa === bb) return "igual";
  const diff = aa > bb ? aa - bb : bb - aa;
  const maior = aa > bb ? aa : bb;
  if (diff <= 500n || diff * 20n <= maior) return "proximo";
  return null;
}

/** Faturado − previsto (positivo = veio mais caro que o cadastro). */
export function diferencaPrevistoFaturado(previsto: Cents, faturado: Cents): Cents {
  return faturado - previsto;
}
