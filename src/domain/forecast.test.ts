import { describe, it, expect } from "vitest";
import { jaTemDono, livreParaOVariavel } from "./forecast";

describe("previsão do mês (R6/S2)", () => {
  const p = { livre: 300000n, fixosPendentes: 120300n, parcelasDoMes: 50000n };

  it("já tem dono = fixos pendentes + parcelas do mês (R6)", () => {
    expect(jaTemDono(p)).toBe(170300n);
  });

  it("livre para o variável = livre − fixos pendentes (sem dupla contagem das parcelas)", () => {
    // parcelas do mês já estão no 'livre' via R3/R4 → não subtrai de novo
    expect(livreParaOVariavel(p)).toBe(179700n);
  });

  it("sem fixos pendentes, o livre para o variável é o próprio livre", () => {
    expect(livreParaOVariavel({ livre: 300000n, fixosPendentes: 0n, parcelasDoMes: 0n })).toBe(
      300000n,
    );
  });
});
