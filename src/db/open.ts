/**
 * Abre o SQLite com a configuração do projeto. Sem `server-only`:
 * também é usado pelos scripts de linha de comando (bootstrap, usuário, demo).
 *
 * Concorrência — o ponto delicado do SQLite em Node:
 * - SQLite tem UM escritor por vez. O driver (libsql) é síncrono: se uma escrita
 *   esperar o lock de outra conexão DO MESMO processo, o busy-wait congela o
 *   event loop e a transação que segura o lock nunca termina (deadlock).
 * - Por isso, dentro do processo, toda escrita passa por uma fila assíncrona
 *   (`writeLock`): `db.transaction` segura a fila do BEGIN IMMEDIATE ao COMMIT;
 *   escritas avulsas pegam a fila só durante o statement. Leituras (SELECT) não
 *   esperam: com WAL elas leem o último commit em paralelo.
 * - Entre processos (app × scripts) vale o busy_timeout do SQLite.
 * - Escrever pelo `db` raiz DENTRO de um `db.transaction` (em vez do `tx`)
 *   travaria a fila para sempre: isso vira erro explícito.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient, type Client, type InStatement } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";

export type Db = LibSQLDatabase<typeof schema> & { $client: Client };

/** Transação Drizzle (callback de `db.transaction`). */
export type DbTx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** O banco raiz ou uma transação em andamento. */
export type DbClient = Db | DbTx;

/** Espera por lock de OUTRO processo antes de SQLITE_BUSY. */
const BUSY_TIMEOUT_MS = 5_000;

/** Fila FIFO assíncrona: um dono por vez. */
class Mutex {
  #tail: Promise<void> = Promise.resolve();
  lock(): Promise<() => void> {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const prev = this.#tail;
    this.#tail = prev.then(() => held);
    return prev.then(() => release);
  }
}

function isRead(stmt: InStatement): boolean {
  const text = typeof stmt === "string" ? stmt : stmt.sql;
  return /^\s*select\b/i.test(text);
}

export function openDb(url: string): Db {
  if (url.startsWith("file:") && !url.includes(":memory:")) {
    mkdirSync(path.dirname(url.slice("file:".length)), { recursive: true });
  }
  const raw = createClient({ url, timeout: BUSY_TIMEOUT_MS });
  const writeLock = new Mutex();
  const inTransaction = new AsyncLocalStorage<true>();

  async function serialized<T>(fn: () => Promise<T>): Promise<T> {
    if (inTransaction.getStore()) {
      throw new Error(
        "Escrita pelo `db` raiz dentro de db.transaction — use o `tx` do callback.",
      );
    }
    const release = await writeLock.lock();
    try {
      return await fn();
    } finally {
      release();
    }
  }

  // O cliente que o Drizzle usa: escritas avulsas entram na fila.
  const client = new Proxy(raw, {
    get(target, prop, receiver) {
      switch (prop) {
        case "execute":
          return (stmt: InStatement) =>
            isRead(stmt) ? target.execute(stmt) : serialized(() => target.execute(stmt));
        case "batch":
          return (stmts: InStatement[], mode?: "write" | "read" | "deferred") =>
            serialized(() => target.batch(stmts, mode));
        case "executeMultiple":
          return (sql: string) => serialized(() => target.executeMultiple(sql));
        case "migrate":
          return (stmts: InStatement[]) => serialized(() => target.migrate(stmts));
        default: {
          const value = Reflect.get(target, prop, receiver);
          return typeof value === "function" ? value.bind(target) : value;
        }
      }
    },
  });

  // WAL lets readers run alongside the writer; NORMAL sync is durable under WAL
  // and avoids an fsync per commit; temp tables and sorts stay in memory.
  void raw
    .executeMultiple(
      "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA temp_store = MEMORY;",
    )
    .catch(() => {});

  const db = drizzle(client, { schema }) as Db;

  // `db.transaction` segura a fila do BEGIN ao COMMIT/ROLLBACK.
  const transaction = db.transaction.bind(db);
  db.transaction = (async (...args: Parameters<Db["transaction"]>) =>
    serialized(() => inTransaction.run(true, () => transaction(...args)))) as Db["transaction"];

  return db;
}
