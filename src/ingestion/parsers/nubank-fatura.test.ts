import { describe, it, expect } from "vitest";
import { parseNubankFaturaCsv } from "./nubank-fatura";

// Amostra real reduzida (fatura Nubank).
const CSV = `date,title,amount
2026-06-26,Pagamento recebido,"- 1.227,26"
2026-06-26,IOF de compra internacional,"3,99"
2026-06-26,Anthropic* Claude Sub,"114,14"
2026-06-25,Gnt*Temu - Parcela 3/6,"35,10"
2026-06-25,Airbnb Pagam*Airbnb * - Parcela 4/6,"174,10"`;

describe("parseNubankFaturaCsv", () => {
  const txs = parseNubankFaturaCsv(CSV);

  it("lê valores BR em centavos, com sinal", () => {
    expect(txs).toHaveLength(5);
    expect(txs[0]).toMatchObject({ amount: -122726n, tipo: "pagamento" });
    expect(txs[1]).toMatchObject({ amount: 399n, tipo: "iof" });
    expect(txs[2]).toMatchObject({ amount: 11414n, tipo: "compra" });
  });

  it("detecta parcela e limpa o título (R1b)", () => {
    const temu = txs[3];
    expect(temu.amount).toBe(3510n); // valor já arredondado pelo banco 
    expect(temu.description).toBe("Gnt*Temu");
    expect(temu.installment).toEqual({ numero: 3, total: 6 });
    expect(txs[4].installment).toEqual({ numero: 4, total: 6 });
    expect(txs[4].description).toBe("Airbnb Pagam*Airbnb *");
  });

  it("dedupeKey composto é estável e distingue repetidos", () => {
    const dups = parseNubankFaturaCsv(
      `date,title,amount\n2026-06-25,X,"1,00"\n2026-06-25,X,"1,00"`,
    );
    expect(dups[0].dedupeKey).not.toBe(dups[1].dedupeKey);
    expect(dups[1].dedupeKey).toMatch(/#1$/);
  });
});
