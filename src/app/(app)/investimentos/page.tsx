/**
 * Investimentos (S13): total aportado por destino, sem rendimento (referência).
 * Investimento = transferência, jamais despesa (I6) — fica FORA do livre (R5).
 */
import { PageHeader } from "@/components/page-header";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getVisao } from "@/lib/dal";
import { listInvestmentAccounts, listSpendableAccounts } from "@/server/catalog";
import { totalAportadoPorDestino } from "@/server/reporting";
import { formatBRL, sum } from "@/domain/money";
import { AporteForm } from "./aporte-form";

export const dynamic = "force-dynamic";

export default async function InvestimentosPage() {
  const { contas: visao } = await getVisao();
  const [porDestino, investimentos, contas] = await Promise.all([
    totalAportadoPorDestino(visao),
    listInvestmentAccounts(),
    listSpendableAccounts(),
  ]);
  const contasCorrentes = contas.filter((c) => c.kind === "corrente");
  const total = sum(porDestino.map((d) => d.total));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Investimentos"
        description="Dinheiro guardado não é gasto: aportes saem do livre, mas não entram nos relatórios de despesa."
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="flex flex-col gap-4 xl:col-span-7">
          <Card className="gap-5">
            <CardHeader>
              <CardTitle className="font-normal">Total aportado</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl leading-none tracking-tight tabular-nums">
                {formatBRL(total)}
              </div>
              <p className="text-muted-foreground mt-1 text-xs">
                sem rendimento (referência) · fora do “livre de verdade”
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Por destino</CardTitle>
            </CardHeader>
            <CardContent>
              {porDestino.length === 0 ? (
                <p className="text-muted-foreground py-6 text-center text-sm">
                  Nenhum destino de investimento cadastrado.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Destino</TableHead>
                      <TableHead className="text-right">Aportado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {porDestino.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell>{d.name}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatBRL(d.total)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="xl:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle>Novo aporte</CardTitle>
            </CardHeader>
            <CardContent>
              <AporteForm contas={contasCorrentes} investimentos={investimentos} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
