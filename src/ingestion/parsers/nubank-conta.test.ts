import { describe, it, expect } from "vitest";
import { parseNubankContaOfx, parseNubankContaCsv } from "./nubank-conta";

// Amostra real reduzida (conta Nubank).
const OFX = `<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT</TRNTYPE>
<DTPOSTED>20260602000000[-3:BRT]</DTPOSTED>
<TRNAMT>-7.96</TRNAMT>
<FITID>6a1f5405-49a3-4ecf-82cb-af8e0b17f36e</FITID>
<MEMO>Compra no débito - FARMACIA SAO JOAO</MEMO>
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT</TRNTYPE>
<DTPOSTED>20260617000000[-3:BRT]</DTPOSTED>
<TRNAMT>70.00</TRNAMT>
<FITID>6a33512e-f6a7-4ead-9f51-c1cf8faca545</FITID>
<MEMO>Transferência recebida pelo Pix - Amanda</MEMO>
</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

const CSV = `Data,Valor,Identificador,Descrição
02/06/2026,-7.96,6a1f5405-49a3-4ecf-82cb-af8e0b17f36e,Compra no débito - FARMACIA SAO JOAO
17/06/2026,70.00,6a33512e-f6a7-4ead-9f51-c1cf8faca545,Transferência recebida pelo Pix - Amanda`;

describe("parseNubankContaOfx", () => {
  it("extrai lançamentos com ID estável, data, valor (centavos) e sinal", () => {
    const txs = parseNubankContaOfx(OFX);
    expect(txs).toHaveLength(2);
    expect(txs[0]).toMatchObject({
      dedupeKey: "nubank-conta:6a1f5405-49a3-4ecf-82cb-af8e0b17f36e",
      description: "Compra no débito - FARMACIA SAO JOAO",
      amount: -796n,
      suggestedAccountKind: "corrente",
    });
    expect(txs[0].date.toISOString().slice(0, 10)).toBe("2026-06-02");
    expect(txs[1].amount).toBe(7000n); // Pix recebido (+)
  });
});

describe("parseNubankContaCsv", () => {
  it("lê o CSV equivalente com o mesmo resultado", () => {
    const txs = parseNubankContaCsv(CSV);
    expect(txs).toHaveLength(2);
    expect(txs[0].dedupeKey).toBe("nubank-conta:6a1f5405-49a3-4ecf-82cb-af8e0b17f36e");
    expect(txs[0].amount).toBe(-796n);
    expect(txs[1].amount).toBe(7000n);
  });
});
