/**
 * Importar extrato (ingestão manual): upload de OFX/CSV → parser determinístico
 * (I1) → staging (dedup I8) na conta escolhida. Depois você confirma (S12).
 */
import { PageHeader } from "@/components/page-header";
import { verifySession } from "@/lib/dal";
import { listSpendableAccounts } from "@/server/catalog";
import { ImportForm } from "./import-form";

export const dynamic = "force-dynamic";

export default async function ImportarPage() {
  await verifySession();
  const contas = await listSpendableAccounts();
  return (
    <>
      <PageHeader
        title="Importar extrato"
        description="Os lançamentos vão para a fila de confirmação — nada conta no saldo sem a sua revisão, e reimportar o mesmo arquivo não duplica."
      />
      <div className="bg-card ring-foreground/8 flex max-w-md flex-col gap-4 rounded-2xl p-5 ring-1">
        <ImportForm contas={contas} />
        <p className="text-muted-foreground border-t pt-4 text-xs">
          Reconhecidos: extrato do Nubank (<code>.ofx</code> ou <code>.csv</code>), fatura do Nubank
          (<code>.csv</code>) e extrato do Sicredi (<code>.ofx</code>). Mercado Pago e outros bancos
          ainda precisam de um arquivo de exemplo para ganhar leitor.
        </p>
      </div>
    </>
  );
}
