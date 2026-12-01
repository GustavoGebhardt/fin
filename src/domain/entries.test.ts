import { describe, it, expect } from "vitest";
import { sum } from "./money";
import { montarDespesa, montarReembolso, montarTransferencia, montarAjuste, montarBaixa } from "./entries";

const total = (ps: { amount: bigint }[]) => sum(ps.map((p) => p.amount));
const saldo = (ps: { accountId: string; amount: bigint }[], id: string) =>
  sum(ps.filter((p) => p.accountId === id).map((p) => p.amount));

describe("montarDespesa", () => {
  it("despesa simples fecha em zero", () => {
    const ps = montarDespesa({
      despesaAccountId: "despesa:mercado",
      origemAccountId: "cartao-nubank",
      valor: 30000n,
    });
    expect(total(ps)).toBe(0n);
    expect(saldo(ps, "despesa:mercado")).toBe(30000n); // gasto líquido = cheio
  });

  it("rateio: valor cheio na origem, líquido = minha parte (caso Claude)", () => {
    // Claude 118,41, metade reembolsável (59,20) por uma contraparte
    const ps = montarDespesa({
      despesaAccountId: "despesa:apps-ia",
      origemAccountId: "cartao-nubank",
      valor: 11841n,
      reembolso: { aReceberAccountId: "a_receber:irmao", valor: 5920n },
    });
    expect(total(ps)).toBe(0n); // balanceado
    expect(saldo(ps, "cartao-nubank")).toBe(-11841n); // cartão cobrou o CHEIO
    expect(saldo(ps, "despesa:apps-ia")).toBe(11841n - 5920n); // líquido = 59,21
    expect(saldo(ps, "a_receber:irmao")).toBe(5920n); // ele me deve
  });

  it("pass-through (100% reembolsado): gasto líquido = 0", () => {
    const ps = montarDespesa({
      despesaAccountId: "despesa:mercado",
      origemAccountId: "cartao-nubank",
      valor: 20000n,
      reembolso: { aReceberAccountId: "a_receber:mae", valor: 20000n },
    });
    expect(total(ps)).toBe(0n);
    expect(saldo(ps, "despesa:mercado")).toBe(0n); // não foi gasto meu
    expect(saldo(ps, "a_receber:mae")).toBe(20000n);
  });
});

describe("montarReembolso", () => {
  it("liquidação reduz o a-receber e entra no destino", () => {
    const ps = montarReembolso({
      destinoAccountId: "conta-nubank",
      aReceberAccountId: "a_receber:irmao",
      valor: 5920n,
    });
    expect(total(ps)).toBe(0n);
    expect(saldo(ps, "conta-nubank")).toBe(5920n);
    expect(saldo(ps, "a_receber:irmao")).toBe(-5920n);
  });
});

describe("montarTransferencia", () => {
  it("para(+) / de(−), fecha em zero (pagamento de fatura)", () => {
    const ps = montarTransferencia({
      deAccountId: "conta-sicredi",
      paraAccountId: "cartao-nubank",
      valor: 50000n,
    });
    expect(total(ps)).toBe(0n);
    expect(saldo(ps, "cartao-nubank")).toBe(50000n); // reduz a dívida (passivo negativo)
    expect(saldo(ps, "conta-sicredi")).toBe(-50000n);
  });
});

describe("montarAjuste (conciliação)", () => {
  it("conta(+delta) / ajuste(−delta), fecha em zero", () => {
    const ps = montarAjuste({
      contaAccountId: "conta-sicredi",
      ajusteAccountId: "ajuste:conciliacao",
      delta: 16900n, // banco tem R$169 a mais que o derivado
    });
    expect(total(ps)).toBe(0n);
    expect(saldo(ps, "conta-sicredi")).toBe(16900n);
    expect(saldo(ps, "ajuste:conciliacao")).toBe(-16900n);
  });

  it("delta negativo (banco tem menos que o derivado)", () => {
    const ps = montarAjuste({
      contaAccountId: "conta-sicredi",
      ajusteAccountId: "ajuste:conciliacao",
      delta: -500n,
    });
    expect(total(ps)).toBe(0n);
    expect(saldo(ps, "conta-sicredi")).toBe(-500n);
  });
});

describe("montarDespesa com IOF (R8)", () => {
  it("categoria recebe (cheio − iof); IOF à parte; cartão cobra o cheio", () => {
    const ps = montarDespesa({
      despesaAccountId: "despesa:viagem",
      origemAccountId: "cartao-nubank",
      valor: 100000n, // 1.000,00 cheios
      iof: { iofAccountId: "despesa:iof", valor: 4538n }, // 45,38 de IOF
    });
    expect(total(ps)).toBe(0n);
    expect(saldo(ps, "cartao-nubank")).toBe(-100000n); // cheio
    expect(saldo(ps, "despesa:viagem")).toBe(95462n); // 1.000 − 45,38
    expect(saldo(ps, "despesa:iof")).toBe(4538n);
  });
});

describe("montarBaixa", () => {
  it("a-receber vira perda (despesa); fecha em zero", () => {
    const ps = montarBaixa({
      aReceberAccountId: "a_receber:amigo",
      perdaAccountId: "despesa:perdas",
      valor: 5920n,
    });
    expect(total(ps)).toBe(0n);
    expect(saldo(ps, "despesa:perdas")).toBe(5920n);
    expect(saldo(ps, "a_receber:amigo")).toBe(-5920n);
  });
});
