/**
 * Tipos de coluna do SQLite que o domínio precisa.
 *
 * O SQLite só tem INTEGER/TEXT/REAL/BLOB; estes tipos devolvem ao código os
 * mesmos valores JS que o schema Postgres devolvia, para o domínio não mudar.
 */
import { sql } from "drizzle-orm";
import { customType, integer } from "drizzle-orm/sqlite-core";

/**
 * Centavos exatos: INTEGER de 64 bits no banco, `bigint` no JS.
 * O driver lê como `number` e recusa (RangeError) qualquer valor fora da faixa
 * segura (±9·10¹⁵ centavos) em vez de arredondar — falha alto, nunca perde centavo.
 */
export const cents = customType<{ data: bigint; driverData: number | bigint }>({
  dataType: () => "integer",
  toDriver: (v) => v,
  fromDriver: (v) => BigInt(v),
});

/**
 * Data civil (dia, sem hora) como TEXT `YYYY-MM-DD`: ordena e compara
 * lexicograficamente. Mesmo contrato do `date` (mode "date") do Postgres:
 * grava o dia UTC do `Date`, lê como meia-noite UTC.
 */
export const civilDate = customType<{ data: Date; driverData: string }>({
  dataType: () => "text",
  toDriver: (v) => v.toISOString().slice(0, 10),
  fromDriver: (v) => new Date(`${v}T00:00:00.000Z`),
});

/** Instante em milissegundos (INTEGER), com default no próprio banco. */
export const createdAt = (name = "created_at") =>
  integer(name, { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`);

/** Booleano (0/1). */
export const bool = (name: string) => integer(name, { mode: "boolean" });
