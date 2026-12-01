import { describe, it, expect } from "vitest";
import { sum } from "./money";
import { projetarParcelas, parcelasFuturasComprometidas } from "./installments";

const nubank = { fechamento: 25, vencimento: 2 };
const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const iso = (x: Date) => x.toISOString().slice(0, 10);

describe("projetarParcelas (R1b)", () => {
  it("split é exato ao centavo (Airbnb 6x) e mês a mês", () => {
    // 1.044,79 em 6x → soma das parcelas == total, sem perder centavo
    const ps = projetarParcelas(
      { total: 104479n, parcelas: 6, primeiraCompra: d("2026-05-20") },
      nubank,
    );
    expect(ps).toHaveLength(6);
    expect(sum(ps.map((p) => p.valor))).toBe(104479n);
    // o resto (1 centavo) vai na primeira parcela
    expect(ps[0].valor).toBe(17414n);
    expect(ps[1].valor).toBe(17413n);
    // vencimentos consecutivos: parcela 1 vence 02/06, 2 vence 02/07...
    expect(iso(ps[0].fatura.vencimento)).toBe("2026-06-02");
    expect(iso(ps[1].fatura.vencimento)).toBe("2026-07-02");
    expect(iso(ps[5].fatura.vencimento)).toBe("2026-11-02");
  });
});

describe("parcelasFuturasComprometidas (R4)", () => {
  it("soma só as não realizadas (evita dupla contagem com R3)", () => {
    const ps = projetarParcelas(
      { total: 60000n, parcelas: 6, primeiraCompra: d("2026-05-20") },
      nubank,
    );
    // 6x de 100,00; parcela 1 já realizada → R4 = 5 * 100,00
    expect(parcelasFuturasComprometidas(ps, 1)).toBe(50000n);
    // nenhuma realizada → R4 = total
    expect(parcelasFuturasComprometidas(ps, 0)).toBe(60000n);
    // todas realizadas → R4 = 0
    expect(parcelasFuturasComprometidas(ps, 6)).toBe(0n);
  });
});

describe("projetarParcelas — compra no fim do mês", () => {
  it("uma parcela por fatura mesmo começando dia 31", () => {
    const ps = projetarParcelas(
      { total: 30000n, parcelas: 3, primeiraCompra: d("2026-01-31") },
      { fechamento: 2, vencimento: 10 },
    );
    expect(ps.map((p) => iso(p.data))).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    expect(ps.map((p) => iso(p.fatura.vencimento))).toEqual([
      "2026-02-10",
      "2026-03-10",
      "2026-04-10",
    ]);
  });
});
