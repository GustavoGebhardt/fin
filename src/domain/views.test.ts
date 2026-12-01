import { describe, it, expect } from "vitest";
import { type LedgerEntry } from "./ledger";
import {
  livreDeVerdade,
  dividaDeCartao,
  saldoContasCorrentes,
  espelhoEixos,
} from "./views";

function entry(id: string, postings: LedgerEntry["postings"]): LedgerEntry {
  return { id, occurredOn: new Date("2026-06-01"), postings };
}

describe("livre de verdade (R5)", () => {
  // Cenário: salário cai na conta, uma compra no crédito acumula na fatura,
  // e um aporte sai da conta para investimento (que fica FORA do livre).
  const salario = entry("salario", [
    { accountId: "conta:sicredi", kind: "corrente", amount: 500000n }, // +5.000,00
    { accountId: "renda:salario", kind: "renda", amount: -500000n },
  ]);
  const compraCredito = entry("compra", [
    { accountId: "despesa:mercado", kind: "despesa", amount: 30000n }, // 300,00
    { accountId: "cartao:nubank", kind: "cartao", amount: -30000n },
  ]);
  const aporte = entry("aporte", [
    { accountId: "invest:capital-social", kind: "investimento", amount: 100000n },
    { accountId: "conta:sicredi", kind: "corrente", amount: -100000n }, // -1.000,00
  ]);

  const entries = [salario, compraCredito, aporte];

  it("contas correntes = salário − aporte", () => {
    expect(saldoContasCorrentes(entries)).toBe(400000n); // 4.000,00
  });

  it("dívida de cartão é positiva (R3)", () => {
    expect(dividaDeCartao(entries)).toBe(30000n); // 300,00
  });

  it("livre = correntes − dívida − parcelas futuras; investimento fora (R5)", () => {
    // sem parcelas futuras: 4.000,00 − 300,00 = 3.700,00
    expect(livreDeVerdade(entries)).toBe(370000n);
    // com 1.203,00 comprometidos em parcelas futuras (R4/R6)
    expect(livreDeVerdade(entries, 120300n)).toBe(249700n); // 2.497,00
  });
});

describe("espelhoEixos (S4)", () => {
  it("agrega o gasto nos dois eixos ortogonais", () => {
    const e = espelhoEixos([
      { valor: "necessidade", tempo: "variavel", total: 10000n }, // Mercado
      { valor: "superfluo", tempo: "variavel", total: 5000n }, // Delivery
      { valor: "superfluo", tempo: "fixo", total: 3000n }, // Streaming
    ]);
    expect(e.total).toBe(18000n);
    expect(e.necessidade).toBe(10000n);
    expect(e.superfluo).toBe(8000n);
    expect(e.fixo).toBe(3000n);
    expect(e.variavel).toBe(15000n);
    // cada eixo particiona o total
    expect(e.necessidade + e.superfluo).toBe(e.total);
    expect(e.fixo + e.variavel).toBe(e.total);
  });

  it("lida com lista vazia", () => {
    const e = espelhoEixos([]);
    expect(e.total).toBe(0n);
  });
});
