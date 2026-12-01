/**
 * Parser determinístico da CONTA Nubank (débito/Pix) — OFX e CSV (I1).
 *
 * O valor é extraído de forma determinística (parseReais do domínio); a IA nunca
 * toca o número. Tem ID estável por lançamento (FITID/Identificador = UUID) →
 * idempotência trivial (I8). O sinal é o da fonte (negativo = saída).
 */
import { parseReais } from "@/domain/money";
import type { RawTransaction } from "../parser";
import { ofxField, parseOfxDate, parseBrDate } from "./ofx-utils";

const SOURCE = "nubank-conta";

export function parseNubankContaOfx(text: string): RawTransaction[] {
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

export function parseNubankContaCsv(text: string): RawTransaction[] {
  const lines = text.trim().split(/\r?\n/).slice(1); // pula cabeçalho
  const out: RawTransaction[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    // Data,Valor,Identificador,Descrição — Descrição pode conter vírgulas.
    const [data, valor, id, ...descParts] = line.split(",");
    if (!data || !valor || !id) continue;
    out.push({
      dedupeKey: `${SOURCE}:${id}`,
      date: parseBrDate(data),
      description: descParts.join(",").trim(),
      amount: parseReais(valor),
      suggestedAccountKind: "corrente",
    });
  }
  return out;
}
