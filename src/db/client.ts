/**
 * Cliente do banco: SQLite (libsql) + Drizzle.
 *
 * Reusado pelo app (via DAL), pelo MCP e pelos scripts — mesmo arquivo, mesmo
 * schema. Conexão LAZY (criada no primeiro uso) para não exigir DATABASE_URL em
 * build-time; singleton em dev para sobreviver ao hot-reload do Next.
 *
 * Concorrência: WAL deixa leitores e o escritor em paralelo; toda
 * `db.transaction` abre com BEGIN IMMEDIATE (default do libsql), então
 * transações de escrita são serializadas pelo próprio banco — é o que substitui
 * o `SELECT … FOR UPDATE` do Postgres.
 */
import "server-only";
import { openDb, type Db } from "./open";

export type { Db, DbTx, DbClient } from "./open";

const globalForDb = globalThis as unknown as { __db?: Db };

function init(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida (ex.: file:./data/financeiro.db)");
  const instance = openDb(url);
  globalForDb.__db = instance;
  return instance;
}

/** Acesso lazy ao Drizzle. Abre o arquivo só quando uma query é executada. */
export const db = new Proxy({} as Db, {
  get(_target, prop, receiver) {
    const instance = globalForDb.__db ?? init();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
