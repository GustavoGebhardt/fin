import { describe, it, expect } from "vitest";
import { parseSicrediOfx, isSicrediOfx } from "./sicredi";

// ⚠️ AMOSTRA SINTÉTICA (escrita à mão no padrão OFX SGML BACEN) — NÃO é um
// export real do Sicredi. Estes testes provam o parser contra o padrão, não
// contra o banco. Ao obter um arquivo real: substituir e remover este aviso.
const OFX_SICREDI = `OFXHEADER:100
DATA:OFXSGML
VERSION:151
SECURITY:NONE
ENCODING:UTF-8
CHARSET:1252
COMPRESSION:NONE
OLDFILEUID:NONE
NEWFILEUID:NONE

<OFX>
<SIGNONMSGSRSV1>
<SONRS>
<STATUS>
<CODE>0
<SEVERITY>INFO
</STATUS>
<LANGUAGE>POR
<FI>
<ORG>SICREDI
<FID>085
</FI>
</SONRS>
</SIGNONMSGSRSV1>
<BANKMSGSRSV1>
<STMTTRNRS>
<TRNUID>1001
<STMTRS>
<CURDEF>BRL
<BANKACCTFROM>
<BANKID>748
<ACCTID>12345-6
<ACCTTYPE>CHECKING
</BANKACCTFROM>
<BANKTRANLIST>
<DTSTART>20260601000000[-3:BRT]
<DTEND>20260630000000[-3:BRT]
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20260610000000[-3:BRT]
<TRNAMT>-150.00
<FITID>20260610001
<MEMO>Pix Enviado - Padaria do Ze
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20260615000000[-3:BRT]
<TRNAMT>3200.00
<FITID>20260615001
<MEMO>Crédito Salário
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20260620000000[-3:BRT]
<TRNAMT>-80.50
<FITID>20260620001
<MEMO>TED - Internet
</STMTTRN>
</BANKTRANLIST>
</STMTRS>
</STMTTRNRS>
</BANKMSGSRSV1>
</OFX>`;

describe("isSicrediOfx", () => {
  it("detecta OFX do Sicredi pelo BANKID 748", () => {
    expect(isSicrediOfx(OFX_SICREDI)).toBe(true);
  });

  it("detecta OFX do Sicredi pelo nome ORG", () => {
    expect(isSicrediOfx("<ORG>SICREDI\n")).toBe(true);
  });

  it("rejeita OFX de outro banco", () => {
    expect(isSicrediOfx("<BANKID>237\n<ORG>Bradesco")).toBe(false);
  });

  it("rejeita arquivo não-OFX", () => {
    expect(isSicrediOfx("date,title,amount")).toBe(false);
  });
});

describe("parseSicrediOfx", () => {
  it("extrai todos os lançamentos", () => {
    const txs = parseSicrediOfx(OFX_SICREDI);
    expect(txs).toHaveLength(3);
  });

  it("converte datas corretamente", () => {
    const txs = parseSicrediOfx(OFX_SICREDI);
    expect(txs[0]!.date).toEqual(new Date("2026-06-10T00:00:00Z"));
    expect(txs[1]!.date).toEqual(new Date("2026-06-15T00:00:00Z"));
  });

  it("converte valores em centavos com sinal correto", () => {
    const txs = parseSicrediOfx(OFX_SICREDI);
    expect(txs[0]!.amount).toBe(-15000n); // -150,00
    expect(txs[1]!.amount).toBe(320000n);  // +3200,00
    expect(txs[2]!.amount).toBe(-8050n);   // -80,50
  });

  it("usa FITID estável como dedupeKey (I8)", () => {
    const txs = parseSicrediOfx(OFX_SICREDI);
    expect(txs[0]!.dedupeKey).toBe("sicredi:20260610001");
    expect(txs[1]!.dedupeKey).toBe("sicredi:20260615001");
  });

  it("preserva descrição do MEMO", () => {
    const txs = parseSicrediOfx(OFX_SICREDI);
    expect(txs[0]!.description).toBe("Pix Enviado - Padaria do Ze");
    expect(txs[1]!.description).toBe("Crédito Salário");
  });

  it("sugere kind corrente", () => {
    const txs = parseSicrediOfx(OFX_SICREDI);
    expect(txs[0]!.suggestedAccountKind).toBe("corrente");
  });

  it("retorna array vazio para arquivo sem transações", () => {
    expect(parseSicrediOfx("OFXHEADER:100\n<OFX>\n</OFX>")).toHaveLength(0);
  });
});
