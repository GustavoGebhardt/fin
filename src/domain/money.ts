/**
 * Dinheiro em centavos inteiros.
 *
 * Nunca usamos ponto-flutuante para valor monetário — float é a causa-raiz do
 * "caso dos 5 centavos". Todo valor é um `bigint` de centavos,
 * exato e auditável. Conversão centavo↔real só acontece nas bordas (parsing de
 * entrada e formatação de exibição).
 */

/** Centavos inteiros. Positivo ou negativo (lançamentos têm sinal). */
export type Cents = bigint;

export const ZERO: Cents = 0n;

/** Constrói centavos a partir de um inteiro de centavos. */
export function cents(value: number | bigint): Cents {
  const b = typeof value === "bigint" ? value : BigInt(Math.trunc(value));
  if (typeof value === "number" && !Number.isInteger(value)) {
    throw new RangeError(`cents() exige inteiro de centavos, recebeu ${value}`);
  }
  return b;
}

/** Soma exata de centavos. */
export function sum(values: readonly Cents[]): Cents {
  return values.reduce<Cents>((acc, v) => acc + v, ZERO);
}

export function add(a: Cents, b: Cents): Cents {
  return a + b;
}

export function subtract(a: Cents, b: Cents): Cents {
  return a - b;
}

export function negate(a: Cents): Cents {
  return -a;
}

/**
 * Reparte `total` em `parts` parcelas inteiras **sem perder nem inventar centavo**.
 *
 * O resto da divisão é distribuído de forma determinística entre as primeiras
 * parcelas (uma a uma). É exatamente o que faltava no caso dos 5 centavos: a soma
 * das parcelas é SEMPRE igual ao total, ao centavo. Usado para parcelamento (R1b)
 * e rateio meio-a-meio.
 *
 * Ex.: allocate(11841n, 2) -> [5921n, 5920n]  (Claude 118,41 dividido)
 */
export function allocate(total: Cents, parts: number): Cents[] {
  if (!Number.isInteger(parts) || parts <= 0) {
    throw new RangeError(`allocate() exige parts inteiro > 0, recebeu ${parts}`);
  }
  const n = BigInt(parts);
  const base = total / n; // trunca em direção a zero
  const remainder = total - base * n; // pode ser negativo se total for negativo
  const step = remainder >= 0n ? 1n : -1n;
  let left = remainder >= 0n ? remainder : -remainder;

  const result: Cents[] = [];
  for (let i = 0; i < parts; i++) {
    if (left > 0n) {
      result.push(base + step);
      left -= 1n;
    } else {
      result.push(base);
    }
  }
  return result;
}

export class InvalidAmountError extends Error {
  constructor(public readonly input: string) {
    super(`Valor monetário inválido: "${input}"`);
    this.name = "InvalidAmountError";
  }
}

/**
 * Converte um valor DIGITADO (reais) em centavos inteiros — determinístico, sem
 * float. É a borda de ENTRADA: o número nunca é tocado por float nem IA.
 *
 * Aceita formatos comuns: "1.234,56", "1234,56", "1234.56", "1234", "R$ 12,30",
 * negativos. Regras: separador decimal é o último grupo de 1–2 dígitos no fim;
 * pontos/vírgulas de milhar são removidos. Lança InvalidAmountError se não casar.
 */
export function parseReais(input: string): Cents {
  const cleaned = input.trim().replace(/^R\$\s*/i, "").replace(/\s/g, "");
  const negative = cleaned.startsWith("-");
  const body = negative ? cleaned.slice(1) : cleaned;
  if (body === "") throw new InvalidAmountError(input);

  let intRaw: string;
  let dec = "00";

  if (body.includes(",")) {
    // Vírgula é o separador decimal (BR). Pontos são milhar.
    const parts = body.split(",");
    if (parts.length !== 2 || !/^\d{1,2}$/.test(parts[1])) {
      throw new InvalidAmountError(input);
    }
    intRaw = parts[0].replace(/\./g, "");
    dec = parts[1];
  } else if (body.includes(".")) {
    // Sem vírgula: um único ponto com 1–2 dígitos finais é decimal; senão, milhar.
    const segments = body.split(".");
    const last = segments[segments.length - 1];
    if (segments.length === 2 && /^\d{1,2}$/.test(last)) {
      intRaw = segments[0];
      dec = last;
    } else {
      intRaw = body.replace(/\./g, "");
    }
  } else {
    intRaw = body;
  }

  if (!/^\d+$/.test(intRaw)) throw new InvalidAmountError(input);
  const total = BigInt(intRaw) * 100n + BigInt(dec.padEnd(2, "0"));
  return negative ? -total : total;
}

/** Centavos → texto de input em reais (`1234,56`), sem símbolo — borda de formulário. */
export function formatReaisInput(value: Cents): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const reais = abs / 100n;
  const cs = abs % 100n;
  return `${negative ? "-" : ""}${reais},${cs.toString().padStart(2, "0")}`;
}

/** Formata centavos como BRL para exibição (apenas borda de saída). */
export function formatBRL(value: Cents): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const reais = abs / 100n;
  const cs = abs % 100n;
  const reaisStr = reais
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const csStr = cs.toString().padStart(2, "0");
  return `${negative ? "-" : ""}R$ ${reaisStr},${csStr}`;
}
