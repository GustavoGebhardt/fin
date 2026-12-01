/**
 * Parcelamentos (R1b/R4): cada plano e suas parcelas projetadas. As realizadas
 * já estão no ledger; as futuras compõem o R4 do "livre de verdade".
 */
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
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
import { listInstallmentPlans } from "@/server/installments";
import { projetarParcelas } from "@/domain/installments";
import { formatBRL } from "@/domain/money";

export const dynamic = "force-dynamic";

function fmtData(d: Date): string {
  return d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

export default async function ParcelamentosPage() {
  const { contas: visao } = await getVisao();
  const planos = await listInstallmentPlans(visao);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Parcelamentos"
        description="Parcelas já cobradas contam no saldo; as futuras já são descontadas do livre."
      />

      {planos.length === 0 && (
        <Card>
          <CardContent>
            <p className="text-muted-foreground py-6 text-center text-sm">
              Nenhum parcelamento ativo.
            </p>
          </CardContent>
        </Card>
      )}

      {planos.map((p) => {
        const parcelas =
          p.closingDay != null && p.dueDay != null
            ? projetarParcelas(
                { total: p.total, parcelas: p.count, primeiraCompra: p.firstDate },
                { fechamento: p.closingDay, vencimento: p.dueDay },
              )
            : [];
        return (
          <Card key={p.id}>
            <CardHeader>
              <CardTitle>{p.description ?? "Parcelado"}</CardTitle>
              <CardDescription>
                {formatBRL(p.total)} em {p.count}x · {p.cardName}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Parcela</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parcelas.map((parc) => {
                    const realizada = parc.numero <= p.realizadas;
                    return (
                      <TableRow key={parc.numero}>
                        <TableCell>
                          {parc.numero}/{p.count}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {fmtData(parc.fatura.vencimento)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            className={
                              realizada
                                ? "bg-green-500/10 text-green-700 dark:bg-green-500/15 dark:text-green-300"
                                : "bg-sky-500/10 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
                            }
                          >
                            {realizada ? "lançada" : "futura"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatBRL(parc.valor)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
