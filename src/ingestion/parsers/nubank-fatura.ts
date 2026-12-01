/**
 * Parser determinístico da FATURA do cartão Nubank — CSV (I1).
 *
 * `date,title,amount` (amount em BR: "114,14", "- 1.227,26"). Positivo = compra;
 * negativo = "Pagamento recebido". SEM ID estável → dedup por chave composta
 * (data+título+valor + ordinal para repetidos). Detecta parcela (R1b), IOF (R8)
 * e pagamento de forma determinística a partir do título.
 */
import { parseReais } from "@/domain/money";
import type { RawTransaction } from "../parser";

const SOURCE = "nubank-fatura";
const PARCELA = /^(.*?)\s*-\s*Parcela\s+(\d+)\/(\d+)\s*$/i;

/** CSV de uma linha respeitando aspas duplas. */
function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQuotes) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQuotes = false;
      } else cur += c;
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

export function parseNubankFaturaCsv(text: string): RawTransaction[] {
  const lines = text.trim().split(/\r?\n/).slice(1); // pula cabeçalho
  const out: RawTransaction[] = [];
  const seen = new Map<string, number>();

  for (const line of lines) {
    if (!line.trim()) continue;
    const [date, title, amountRaw] = parseCsvLine(line);
    if (!date || title == null || !amountRaw) continue;

    const amount = parseReais(amountRaw);

    let tipo: RawTransaction["tipo"] = "compra";
    let installment: RawTransaction["installment"];
    let description = title.trim();

    if (amount < 0n || /^pagamento recebido/i.test(title)) {
      tipo = "pagamento";
    } else if (/\biof\b/i.test(title)) {
      tipo = "iof";
    } else {
      const m = title.match(PARCELA);
      if (m) {
        description = m[1].trim();
        installment = { numero: Number(m[2]), total: Number(m[3]) };
      }
    }

    // Dedup composto (sem ID estável): chave + ordinal para linhas idênticas.
    const base = `${SOURCE}:${date}:${title.trim()}:${amount}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    const dedupeKey = n === 0 ? base : `${base}#${n}`;

    out.push({
      dedupeKey,
      date: new Date(`${date}T00:00:00.000Z`),
      description,
      amount,
      suggestedAccountKind: "cartao",
      tipo,
      installment,
    });
  }
  return out;
}
