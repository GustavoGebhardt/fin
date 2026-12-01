/**
 * Zera os dados de MOVIMENTO de um banco de desenvolvimento: lançamentos, fila
 * de importação, parcelamentos e fixos. Mantém usuários, contas, categorias,
 * contrapartes e projetos. Substitui o antigo botão "limpar (dev)" — apagar o
 * ledger é ação de terminal, não de tela (I2 em produção).
 *
 * Uso: npm run db:reset -- --sim
 * Recusa rodar com NODE_ENV=production ou sem o --sim.
 */
import { openDb } from "../src/db/open";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Reset não roda em produção.");
  if (!process.argv.includes("--sim")) {
    console.error(
      "Isto APAGA todos os lançamentos, a fila de importação, parcelamentos e fixos.\n" +
        "Para confirmar: npm run db:reset -- --sim",
    );
    process.exit(1);
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida");

  const db = openDb(url);
  try {
    // Ordem respeita as FKs (filhos antes dos pais).
    await db.$client.batch(
      [
        "DELETE FROM entry_tags",
        "DELETE FROM postings",
        "DELETE FROM staging_transactions",
        "DELETE FROM installment_plans",
        "DELETE FROM ledger_entries",
        "DELETE FROM recurring_expenses",
      ],
      "write",
    );
    console.log("Movimentos apagados. Usuários, contas e categorias mantidos.");
  } finally {
    db.$client.close();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
