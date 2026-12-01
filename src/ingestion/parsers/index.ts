/**
 * Dispatcher de parse: detecta a fonte pelo conteúdo/cabeçalho e delega ao
 * parser determinístico correspondente. Diz de que BANCO e de que TIPO de conta
 * é o arquivo; qual conta cadastrada recebe é decidido depois (pode haver várias
 * contas do mesmo banco — uma por titular, conjunta…).
 */
import { parseNubankContaOfx, parseNubankContaCsv } from "./nubank-conta";
import { parseNubankFaturaCsv } from "./nubank-fatura";
import { parseSicrediOfx, isSicrediOfx } from "./sicredi";
import type { RawTransaction } from "../parser";

export interface ParsedFile {
  readonly source: string;
  readonly kind: "corrente" | "cartao";
  readonly institution: string;
  readonly txs: RawTransaction[];
}

export function parseFile(content: string): ParsedFile | null {
  const head = content.slice(0, 600);

  // OFX SGML genérico — distingue por banco antes de despachar.
  if (/OFXHEADER|<OFX>/i.test(head)) {
    if (isSicrediOfx(head)) {
      return { source: "sicredi", kind: "corrente", institution: "Sicredi", txs: parseSicrediOfx(content) };
    }
    // Fallback: Nubank conta OFX (FITID = UUID estável).
    return { source: "nubank-conta", kind: "corrente", institution: "Nubank", txs: parseNubankContaOfx(content) };
  }

  const firstLine = content.split(/\r?\n/)[0] ?? "";

  if (/^Data,Valor,Identificador/i.test(firstLine)) {
    return { source: "nubank-conta", kind: "corrente", institution: "Nubank", txs: parseNubankContaCsv(content) };
  }
  if (/^date,title,amount/i.test(firstLine)) {
    return { source: "nubank-fatura", kind: "cartao", institution: "Nubank", txs: parseNubankFaturaCsv(content) };
  }

  return null;
}
