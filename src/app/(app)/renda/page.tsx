/** Entrada de renda (salário, freelance…). Server Component + form client. */
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { verifySession } from "@/lib/dal";
import { listSpendableAccounts } from "@/server/catalog";
import { RendaForm } from "./renda-form";

export const dynamic = "force-dynamic";

export default async function RendaPage() {
  await verifySession();
  const contas = (await listSpendableAccounts()).filter((c) => c.kind === "corrente");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Receber"
        description="Salário, freelas e outras entradas de dinheiro."
      />
      <Card className="max-w-md">
        <CardContent>
          <RendaForm contas={contas} />
        </CardContent>
      </Card>
    </div>
  );
}
