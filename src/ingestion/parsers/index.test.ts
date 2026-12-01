import { describe, it, expect } from "vitest";
import { parseFile } from "./index";

describe("parseFile (dispatcher)", () => {
  it("detecta OFX da conta", () => {
    const ofx = `OFXHEADER:100\nDATA:OFXSGML\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20260602000000</DTPOSTED><TRNAMT>-7.96</TRNAMT><FITID>abc</FITID><MEMO>x</MEMO></STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
    const r = parseFile(ofx);
    expect(r?.source).toBe("nubank-conta");
    expect(r?.kind).toBe("corrente");
    expect(r?.institution).toBe("Nubank");
    expect(r?.txs).toHaveLength(1);
  });

  it("detecta CSV da conta e da fatura pelo cabeçalho", () => {
    const conta = parseFile("Data,Valor,Identificador,Descrição\n02/06/2026,-7.96,abc,x");
    expect(conta?.source).toBe("nubank-conta");
    const fatura = parseFile(`date,title,amount\n2026-06-26,Claude,"114,14"`);
    expect(fatura?.source).toBe("nubank-fatura");
    expect(fatura?.kind).toBe("cartao");
  });

  it("retorna null para formato desconhecido", () => {
    expect(parseFile("qualquer coisa")).toBeNull();
  });
});
