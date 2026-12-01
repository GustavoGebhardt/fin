/**
 * Contrato do parser determinístico por fonte (I1).
 *
 * A leitura do VALOR é SEMPRE determinística — a IA nunca parseia número (I1).
 * Cada fonte tem o seu parser (src/ingestion/parsers), que transforma um
 * arquivo bruto em lançamentos brutos + uma chave de idempotência estável (I8).
 */
import type { Cents } from "@/domain/money";
import type { AccountKind } from "@/domain/ledger";

export type SourceId =
  | "nubank-conta"
  | "nubank-fatura"
  | "sicredi"
  | "mercado-pago"
  | "nubank-pj";

/** Um lançamento bruto extraído de um arquivo, antes de virar evento no ledger. */
export interface RawTransaction {
  /** Chave estável por fonte para idempotência (I8). */
  readonly dedupeKey: string;
  readonly date: Date;
  readonly description: string;
  /** Valor cheio em centavos, sinal conforme a fonte (determinístico — I1). */
  readonly amount: Cents;
  /** Pista de conta/cartão de origem, se a fonte fornecer. */
  readonly suggestedAccountKind?: AccountKind;
  /** Tipo deduzido deterministicamente do título (fatura). */
  readonly tipo?: "compra" | "pagamento" | "iof";
  /** Parcela detectada no título ("Parcela k/n") — R1b. */
  readonly installment?: { readonly numero: number; readonly total: number };
}

export interface ParseResult {
  readonly source: SourceId;
  readonly transactions: readonly RawTransaction[];
}

export interface SourceParser {
  readonly source: SourceId;
  /** True se este parser sabe ler o arquivo (por nome/mime/conteúdo). */
  canParse(file: IngestFile): boolean;
  parse(file: IngestFile): Promise<ParseResult>;
}

export interface IngestFile {
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
  /** Origem (ex.: id da mensagem de e-mail) para compor idempotência. */
  readonly sourceRef: string;
}

/** Registro de parsers (preenchido quando tivermos as amostras reais). */
export const parsers: SourceParser[] = [];
