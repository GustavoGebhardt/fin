/**
 * Parcelamento (R1b, R4) — plano pai que projeta parcelas-filhas.
 *
 * - O split usa `allocate`: a soma das parcelas é SEMPRE o total, ao centavo
 * — o resto vai nas primeiras parcelas, nunca se perde centavo.
 * - Cada parcela cai mês a mês; o vencimento é DERIVADO pelo ciclo (R1).
 * - As parcelas futuras (ainda não faturadas) são PROJEÇÕES: entram em
 *   R4 e na timeline, mas não no ledger até serem conciliadas.
 */
import { type Cents, allocate } from "./money";
import { type CicloCartao, type Fatura, faturaDaCompra } from "./billing";
import { diaNoMesUTC } from "./dates";

export interface PlanoParcelamento {
  readonly total: Cents;
  readonly parcelas: number;
  /** Data da compra da 1ª parcela. */
  readonly primeiraCompra: Date;
}

export interface ParcelaProjetada {
  readonly numero: number; // 1..parcelas
  readonly valor: Cents;
  readonly data: Date;
  readonly fatura: Fatura;
}

function addMonthsUTC(date: Date, months: number): Date {
  // Compra dia 31 → parcela de fevereiro no dia 28/29, não em 3 de março.
  return diaNoMesUTC(
    date.getUTCFullYear(),
    date.getUTCMonth() + months,
    date.getUTCDate(),
  );
}

/** Projeta todas as parcelas do plano (valores exatos + vencimentos por R1). */
export function projetarParcelas(
  plano: PlanoParcelamento,
  ciclo: CicloCartao,
): ParcelaProjetada[] {
  const valores = allocate(plano.total, plano.parcelas);
  return valores.map((valor, i) => {
    const data = addMonthsUTC(plano.primeiraCompra, i);
    return { numero: i + 1, valor, data, fatura: faturaDaCompra(data, ciclo) };
  });
}

/**
 * R4 — parcelas futuras comprometidas: soma das parcelas ainda NÃO realizadas
 * (numero > realizadas). As já realizadas viraram lançamento no ledger e contam
 * em R3 — somá-las aqui seria dupla contagem.
 */
export function parcelasFuturasComprometidas(
  projecoes: readonly ParcelaProjetada[],
  realizadas: number,
): Cents {
  return projecoes
    .filter((p) => p.numero > realizadas)
    .reduce<Cents>((acc, p) => acc + p.valor, 0n);
}
