/**
 * Datas civis do domínio. O ledger raciocina por DATA (dia da compra/ocorrência
 * — Pergunta A), nunca por instante. Estes helpers isolam as conversões para o
 * resto do código não repetir truques de timezone.
 */

/**
 * Converte uma data civil "YYYY-MM-DD" (input type=date) em `Date`.
 *
 * Ancorada ao MEIO-DIA local: com a coluna `date` do Postgres só o dia é
 * gravado, e o meio-dia dá 12h de folga para qualquer deslocamento de fuso não
 * mudar o dia (o clássico "salvei dia 5, apareceu dia 4").
 */
export function dataCivil(iso: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    throw new RangeError(`Data civil inválida: "${iso}" (esperado YYYY-MM-DD)`);
  }
  return new Date(`${iso}T12:00:00`);
}

/**
 * Dia `day` do mês (UTC), limitado ao último dia: ciclo com dia 29–31 num mês
 * curto cai no último dia do mês em vez de transbordar para o seguinte
 * (Date.UTC(2026, 3, 31) seria 1º de maio). `monthIndex` pode transbordar o ano.
 */
export function diaNoMesUTC(year: number, monthIndex: number, day: number): Date {
  const ultimo = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, monthIndex, Math.min(day, ultimo)));
}

/** Janela [inicio, proximo) do mês civil de `ref`, em UTC. */
export function inicioDoMes(ref: Date): { inicio: Date; proximo: Date } {
  const y = ref.getUTCFullYear();
  const m = ref.getUTCMonth();
  return {
    inicio: new Date(Date.UTC(y, m, 1)),
    proximo: new Date(Date.UTC(y, m + 1, 1)),
  };
}

/** Mês civil de `ref` no formato `YYYY-MM` (UTC, como `inicioDoMes`). */
export function mesCivil(ref: Date): string {
  return inicioDoMes(ref).inicio.toISOString().slice(0, 7);
}

/** `YYYY-MM` válido (mês 01–12). */
export function mesInicioValido(valor: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(valor);
}

/**
 * Fuso do dono (single-user, Brasil). "Hoje" é decidido AQUI, não pelo relógio
 * do servidor: o container roda em UTC e, depois das 21h em Brasília, `new Date()`
 * já cairia no dia (e às vezes no mês) seguinte.
 */
export const FUSO = "America/Sao_Paulo";

/** Data civil de hoje no fuso do dono, como "YYYY-MM-DD" (input type=date). */
export function hojeIso(agora: Date = new Date()): string {
  // en-CA formata como YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(agora);
}

/** Hoje (data civil no fuso do dono) ancorado ao meio-dia — ver `dataCivil`. */
export function hoje(agora: Date = new Date()): Date {
  return dataCivil(hojeIso(agora));
}
