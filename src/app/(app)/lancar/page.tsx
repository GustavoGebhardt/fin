/**
 * Tela de lançamento manual (S12 manual). Server Component: autz pela DAL e
 * carrega contas/categorias do banco para popular o formulário.
 */
import { PageHeader } from "@/components/page-header";
import { verifySession } from "@/lib/dal";
import { listSpendableAccounts, listLeafCategories, listCounterparties } from "@/server/catalog";
import { listTags } from "@/server/tags";
import { hojeIso } from "@/domain/dates";
import { LancarForm } from "./lancar-form";

export const dynamic = "force-dynamic";

export default async function LancarPage() {
  await verifySession();
  const [contas, categorias, contrapartes, projetos] = await Promise.all([
    listSpendableAccounts(),
    listLeafCategories(),
    listCounterparties(),
    listTags(),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Lançar despesa"
        description="Registre um gasto. Dá para parcelar, separar IOF, marcar projetos e dividir com alguém."
      />
      <div className="bg-card ring-foreground/8 w-full max-w-xl rounded-3xl p-5 ring-1 sm:p-7">
          <LancarForm
            contas={contas}
            categorias={categorias}
            contrapartes={contrapartes}
            projetos={projetos}
            hoje={hojeIso()}
          />
      </div>
    </div>
  );
}
