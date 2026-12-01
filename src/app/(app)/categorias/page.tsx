/**
 * Gerenciamento de categorias (árvore grupos → folhas).
 * Grupos: sem eixos. Folhas: valor (necessidade/supérfluo) + tempo (fixo/variável).
 */
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { verifySession } from "@/lib/dal";
import { listAllCategories } from "@/server/catalog";
import { CategoriasList } from "./categorias-list";

export const dynamic = "force-dynamic";

export default async function CategoriasPage() {
  await verifySession();
  const categorias = await listAllCategories();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Categorias"
        description="Grupos sem eixos; folhas carregam valor (necessidade/supérfluo) e tempo (fixo/variável)."
      />
      <Card className="max-w-2xl">
        <CardContent>
          <CategoriasList categorias={categorias} />
        </CardContent>
      </Card>
    </div>
  );
}
