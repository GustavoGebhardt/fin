/**
 * Parser da conta Sicredi — OFX SGML (I1).
 *
 * ⚠️ ESPECULATIVO: escrito contra o padrão OFX SGML BACEN (código COMPE 748),
 * mas NUNCA validado contra um export real do Sicredi — os testes usam uma
 * amostra sintética. Não viola I1 porque todo resultado passa pela fila de
 * confirmação manual (S12), mas trate como não-confiável até validar com um
 * arquivo real (aí remova este aviso e troque a fixture do teste).
 *
 * FITID é a chave de idempotência (I8). Sinal: negativo = saída (débito/Pix).
 * Detecção: `<BANKID>748</BANKID>` ou `<ORG>SICREDI</ORG>` no cabeçalho OFX.
 */
import { parseReais } from "@/domain/money";
import type { RawTransaction } from "../parser";
import { ofxField, parseOfxDate } from "./ofx-utils";

const SOURCE = "sicredi";

export function parseSicrediOfx(text: string): RawTransaction[] {
  const blocks = text.split("<STMTTRN>").slice(1);
  const out: RawTransaction[] = [];
  for (const block of blocks) {
    const fitid = ofxField(block, "FITID");
    const amount = ofxField(block, "TRNAMT");
    const dt = ofxField(block, "DTPOSTED");
    if (!fitid || !amount || !dt) continue;
    out.push({
      dedupeKey: `${SOURCE}:${fitid}`,
      date: parseOfxDate(dt),
      description: ofxField(block, "MEMO") ?? "",
      amount: parseReais(amount),
      suggestedAccountKind: "corrente",
    });
  }
  return out;
}

/** Heurística de detecção: COMPE 748 ou nome "SICREDI" no OFX. */
export function isSicrediOfx(head: string): boolean {
  return /<BANKID>748<\/BANKID>|<BANKID>748\b/.test(head) ||
    /SICREDI/i.test(head.slice(0, 600));
}
