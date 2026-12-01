/**
 * Projetos / Tags (S5): quanto foi gasto em cada projeto (Noivado, Peakora…).
 * Dimensão ortogonal que cruza categorias — custo líquido (R7).
 */
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getVisao } from "@/lib/dal";
import { custoPorTag } from "@/server/tags";
import { formatBRL } from "@/domain/money";

export const dynamic = "force-dynamic";

export default async function ProjetosPage() {
  const { contas: visao } = await getVisao();
  const projetos = await custoPorTag(visao);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Projetos"
        description="Quanto cada projeto custou, já descontando reembolsos."
      />
      <Card className="max-w-2xl">
        <CardContent>
          {projetos.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              Nenhum projeto/tag cadastrado (seed cria Noivado e Peakora).
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Projeto</TableHead>
                  <TableHead className="text-right">Custo líquido</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {projetos.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{p.name}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatBRL(p.total)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
