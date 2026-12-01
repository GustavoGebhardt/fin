import { db } from "@/db/client";

/** Apaga os dados de movimento entre testes (ordem respeita as FKs). */
export async function limparMovimentos() {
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
}
