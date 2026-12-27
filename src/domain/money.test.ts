import { describe, it, expect } from "vitest";
import {
  cents,
  sum,
  allocate,
  formatBRL,
  formatReaisInput,
  parseReais,
  InvalidAmountError,
  ZERO,
} from "./money";

describe("cents", () => {
  it("aceita inteiro e bigint", () => {
    expect(cents(11841)).toBe(11841n);
    expect(cents(11841n)).toBe(11841n);
  });

  it("rejeita não-inteiro (nada de float)", () => {
    expect(() => cents(59.205)).toThrow(RangeError);
  });
});

describe("allocate", () => {
  it("reparte sem perder nem inventar centavo (rateio meio-a-meio)", () => {
    // Claude 118,41 dividido entre duas pessoas
    const parts = allocate(11841n, 2);
    expect(parts).toEqual([5921n, 5920n]);
    expect(sum(parts)).toBe(11841n);
  });

  it("a soma das parcelas é SEMPRE igual ao total (parcelamento R1b)", () => {
    for (const [total, n] of [
      [10447n, 6], // 104,47 em 6x
      [17413n, 1],
      [35147n, 3],
      [60515n, 7],
      [100n, 3],
      [1n, 4],
    ] as const) {
      expect(sum(allocate(total, n))).toBe(BigInt(total));
    }
  });

  it("preserva o sinal para totais negativos", () => {
    const parts = allocate(-100n, 3);
    expect(sum(parts)).toBe(-100n);
    expect(parts).toEqual([-34n, -33n, -33n]);
  });

  it("regressão do caso dos 5 centavos: arredondar para baixo perderia centavos", () => {
    // O bug: o app arredondava cada parcela para baixo (174,13 -> 174,10) e
    // acumulava divergência. allocate nunca perde: a soma fecha no total real.
    const total = 17413n * 3n; // três parcelas de 174,13 = 522,39
    const naiveRoundedDown = (17413n / 10n) * 10n * 3n; // 174,10 * 3 = 522,30
    expect(naiveRoundedDown).not.toBe(total); // o arredondamento ingênuo erra
    expect(sum(allocate(total, 3))).toBe(total); // allocate acerta ao centavo
  });
});

describe("parseReais", () => {
  it("lê os formatos comuns de entrada para centavos", () => {
    expect(parseReais("1.234,56")).toBe(123456n);
    expect(parseReais("1234,56")).toBe(123456n);
    expect(parseReais("1234.56")).toBe(123456n);
    expect(parseReais("1234")).toBe(123400n);
    expect(parseReais("R$ 12,30")).toBe(1230n);
    expect(parseReais("0,05")).toBe(5n);
    expect(parseReais("1.000.000,00")).toBe(100000000n);
    expect(parseReais("-46,64")).toBe(-4664n);
    expect(parseReais("7,5")).toBe(750n); // uma casa decimal
  });

  it("ida e volta com formatBRL bate ao centavo", () => {
    for (const s of ["1.234,56", "0,05", "1.000.000,00"]) {
      expect(formatBRL(parseReais(s))).toBe(`R$ ${s}`);
    }
  });

  it("rejeita entrada inválida (não inventa número)", () => {
    for (const bad of ["", "abc", "1,234,56", "12,345", "R$"]) {
      expect(() => parseReais(bad)).toThrow(InvalidAmountError);
    }
  });
});

describe("formatReaisInput", () => {
  it("formata centavos para input em reais, sem símbolo", () => {
    expect(formatReaisInput(11841n)).toBe("118,41");
    expect(formatReaisInput(5n)).toBe("0,05");
    expect(parseReais(formatReaisInput(12990n))).toBe(12990n);
  });
});

describe("formatBRL", () => {
  it("formata centavos como BRL", () => {
    expect(formatBRL(11841n)).toBe("R$ 118,41");
    expect(formatBRL(ZERO)).toBe("R$ 0,00");
    expect(formatBRL(100000000n)).toBe("R$ 1.000.000,00");
    expect(formatBRL(-4664n)).toBe("-R$ 46,64");
  });
});
