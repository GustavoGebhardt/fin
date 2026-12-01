/**
 * Evolução mês a mês (S6): gasto (líquido) por mês, para ver tendência.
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
import { gastoPorMes } from "@/server/reporting";
import { formatBRL } from "@/domain/money";
import { EvolucaoChart } from "./evolucao-chart";

export const dynamic = "force-dynamic";

export default async function EvolucaoPage() {
  const { contas: visao } = await getVisao();
  const meses = await gastoPorMes(visao);
  // bigint não atravessa a fronteira RSC→client; reais em number SÓ para o gráfico.
  const chartData = meses.map((m) => ({
    mes: m.mes,
    total: Number(m.total) / 100,
  }));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Evolução"
        description="Quanto saiu por mês, pela data da compra, já descontando reembolsos."
      />

      {meses.length === 0 ? (
        <Card>
          <CardContent>
            <p className="text-muted-foreground py-6 text-center text-sm">
              Sem gastos lançados ainda.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Gasto por mês</CardTitle>
            </CardHeader>
            <CardContent>
              <EvolucaoChart data={chartData} />
            </CardContent>
          </Card>

          <Card className="max-w-md">
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mês</TableHead>
                    <TableHead className="text-right">Gasto</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {meses.map((m) => (
                    <TableRow key={m.mes}>
                      <TableCell>{m.mes}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatBRL(m.total)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
