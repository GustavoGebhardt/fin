import { describe, it, expect } from "vitest";
import { faturaDaCompra, agruparEmFaturas, aplicarPagamentos } from "./billing";

const nubank = { fechamento: 25, vencimento: 2 }; // F=25, V=02
const sicredi = { fechamento: 19, vencimento: 3 }; // F=19, V=03

function d(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}
function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

describe("faturaDaCompra (R1)", () => {
  it("Nubank: compra antes do fechamento", () => {
    // compra 20/05 → fecha 25/05 → vence 02/06 (exemplo da regra R1)
    const f = faturaDaCompra(d("2026-05-20"), nubank);
    expect(iso(f.fechamento)).toBe("2026-05-25");
    expect(iso(f.vencimento)).toBe("2026-06-02");
  });

  it("Nubank: compra depois do fechamento cai na fatura seguinte", () => {
    // compra 26/05 → fecha 25/06 → vence 02/07 (exemplo da regra R1)
    const f = faturaDaCompra(d("2026-05-26"), nubank);
    expect(iso(f.fechamento)).toBe("2026-06-25");
    expect(iso(f.vencimento)).toBe("2026-07-02");
  });

  it("compra no dia exato do fechamento → próxima fatura", () => {
    const f = faturaDaCompra(d("2026-05-25"), nubank);
    expect(iso(f.fechamento)).toBe("2026-06-25");
    expect(iso(f.vencimento)).toBe("2026-07-02");
  });

  it("Sicredi: F=19/V=03", () => {
    expect(iso(faturaDaCompra(d("2026-05-10"), sicredi).vencimento)).toBe("2026-06-03");
    expect(iso(faturaDaCompra(d("2026-05-19"), sicredi).vencimento)).toBe("2026-07-03");
  });

  it("vira o ano corretamente (dezembro)", () => {
    const f = faturaDaCompra(d("2026-12-26"), nubank);
    expect(iso(f.fechamento)).toBe("2027-01-25");
    expect(iso(f.vencimento)).toBe("2027-02-02");
  });
});

describe("agruparEmFaturas", () => {
  it("agrupa compras por fatura e marca a aberta", () => {
    const compras = [
      { data: d("2026-05-20"), valor: 10000n }, // vence 02/06
      { data: d("2026-05-21"), valor: 5000n }, // vence 02/06
      { data: d("2026-05-26"), valor: 7000n }, // vence 02/07
    ];
    const faturas = agruparEmFaturas(compras, nubank, d("2026-05-22"));
    expect(faturas).toHaveLength(2);
    // 1ª fatura (vence 02/06): 150,00; fechamento 25/05 ainda no futuro em 22/05 → aberta
    expect(faturas[0].total).toBe(15000n);
    expect(faturas[0].aberta).toBe(true);
    // 2ª fatura (vence 02/07): 70,00; aberta também (fecha 25/06)
    expect(faturas[1].total).toBe(7000n);
  });
});

describe("aplicarPagamentos (S9)", () => {
  const faturas = [
    { fechamento: d("2026-05-25"), vencimento: d("2026-06-02"), total: 10000n, aberta: false },
    { fechamento: d("2026-06-25"), vencimento: d("2026-07-02"), total: 20000n, aberta: false },
    { fechamento: d("2026-07-25"), vencimento: d("2026-08-02"), total: 5000n, aberta: true },
  ];

  it("quita as fechadas em ordem (FIFO); abertas ficam abertas", () => {
    const s = aplicarPagamentos(faturas, 10000n).map((f) => f.status);
    expect(s).toEqual(["paga", "fechada", "aberta"]);
  });

  it("pagamento parcial marca 'parcial'", () => {
    const s = aplicarPagamentos(faturas, 25000n).map((f) => f.status);
    expect(s).toEqual(["paga", "parcial", "aberta"]);
  });

  it("paga todas as fechadas", () => {
    const s = aplicarPagamentos(faturas, 30000n).map((f) => f.status);
    expect(s).toEqual(["paga", "paga", "aberta"]);
  });
});

describe("faturaDaCompra — ciclo com dia 29–31 (mês curto)", () => {
  it("vencimento dia 31 em abril cai em 30/04, não em 1º de maio", () => {
    const f = faturaDaCompra(d("2026-04-10"), { fechamento: 24, vencimento: 31 });
    expect(iso(f.fechamento)).toBe("2026-04-24");
    expect(iso(f.vencimento)).toBe("2026-04-30");
  });

  it("fechamento dia 30 em fevereiro fecha em 28/02, não em 2 de março", () => {
    const f = faturaDaCompra(d("2026-02-10"), { fechamento: 30, vencimento: 8 });
    expect(iso(f.fechamento)).toBe("2026-02-28");
    expect(iso(f.vencimento)).toBe("2026-03-08");
    // Compra no dia do fechamento efetivo → próxima fatura.
    expect(iso(faturaDaCompra(d("2026-02-28"), { fechamento: 30, vencimento: 8 }).fechamento)).toBe("2026-03-30");
  });
});
