import { describe, it, expect } from "vitest";
import { dataCivil } from "./dates";
import {
  diferencaPrevistoFaturado,
  fixoVigenteNoMes,
  proximidadeDeValor,
} from "./recurring";

describe("fixoVigenteNoMes", () => {
  const dez = dataCivil("2026-12-15");

  it("sem início, vale em qualquer mês", () => {
    expect(fixoVigenteNoMes(null, dez)).toBe(true);
    expect(fixoVigenteNoMes(undefined, dez)).toBe(true);
  });

  it("starts_at posterior ao mês consultado ainda não entra", () => {
    expect(fixoVigenteNoMes("2027-01", dez)).toBe(false);
  });

  it("starts_at no mês ou anterior entra", () => {
    expect(fixoVigenteNoMes("2026-12", dez)).toBe(true);
    expect(fixoVigenteNoMes("2026-01", dez)).toBe(true);
  });
});

describe("proximidadeDeValor", () => {
  it("reconhece valor igual em módulo", () => {
    expect(proximidadeDeValor(-12990n, 12990n)).toBe("igual");
  });

  it("reconhece valor próximo (até 5% ou R$ 5)", () => {
    expect(proximidadeDeValor(18000n, 18400n)).toBe("proximo");
    expect(proximidadeDeValor(10000n, 10400n)).toBe("proximo");
  });

  it("rejeita diferença grande", () => {
    expect(proximidadeDeValor(10000n, 20000n)).toBeNull();
  });
});

describe("diferencaPrevistoFaturado", () => {
  it("faturado menos previsto, com sinal", () => {
    expect(diferencaPrevistoFaturado(18000n, 21437n)).toBe(3437n);
    expect(diferencaPrevistoFaturado(18000n, 17000n)).toBe(-1000n);
  });
});
