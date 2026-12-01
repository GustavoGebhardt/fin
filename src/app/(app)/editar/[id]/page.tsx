import { notFound } from "next/navigation";

import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { verifySession } from "@/lib/dal";
import { listSpendableAccounts, listLeafCategories } from "@/server/catalog";
import { getEntryForEdit } from "@/server/entries";
import { EditarForm } from "./editar-form";

export const dynamic = "force-dynamic";

export default async function EditarPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await verifySession();
  const { id } = await params;

  const [entry, contas, categorias] = await Promise.all([
    getEntryForEdit(id),
    listSpendableAccounts(),
    listLeafCategories(),
  ]);

  if (!entry) notFound();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Editar lançamento"
        description="O original é estornado e um novo lançamento corrigido entra no lugar. O histórico fica registrado."
      />
      <Card className="max-w-xl">
        <CardContent>
          <EditarForm entry={entry} contas={contas} categorias={categorias} />
        </CardContent>
      </Card>
    </div>
  );
}
