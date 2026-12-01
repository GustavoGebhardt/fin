/**
 * Contrapartes (S10): quem-me-deve / a-quem-devo. Saldo de mão dupla por pessoa
 *. Positivo = ela me deve; negativo = eu devo a ela. Form de reembolso abaixo.
 */
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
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
import { verifySession } from "@/lib/dal";
import { listSpendableAccounts, listAllCounterparties } from "@/server/catalog";
import { listCounterpartyBalances } from "@/server/receivables";
import { formatBRL } from "@/domain/money";
import { baixarAReceber } from "./actions";
import { ReembolsoForm } from "./reembolso-form";
import { ContrapartesCrud } from "./contraparte-form";

export const dynamic = "force-dynamic";

export default async function ContrapartesPage() {
  await verifySession();
  const [saldos, destinos, todasContrapartes] = await Promise.all([
    listCounterpartyBalances(),
    listSpendableAccounts(),
    listAllCounterparties(),
  ]);

  const comSaldo = saldos.filter((s) => s.saldo !== 0n);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Contrapartes"
        description="Quem te deve e a quem você deve. Positivo: a pessoa te deve. Negativo: você deve a ela."
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="flex flex-col gap-4 xl:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle>Quem me deve / a quem devo</CardTitle>
            </CardHeader>
            <CardContent>
              {comSaldo.length === 0 ? (
                <p className="text-muted-foreground py-6 text-center text-sm">
                  Nenhum saldo em aberto.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Contraparte</TableHead>
                      <TableHead className="text-right">Saldo</TableHead>
                      <TableHead className="w-24" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {comSaldo.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell>{s.name}</TableCell>
                        <TableCell
                          className={`text-right tabular-nums ${
                            s.saldo > 0n
                              ? "text-green-700 dark:text-green-400"
                              : "text-destructive"
                          }`}
                        >
                          {s.saldo > 0n ? "me deve " : "eu devo "}
                          {formatBRL(s.saldo > 0n ? s.saldo : -s.saldo)}
                        </TableCell>
                        <TableCell className="text-right">
                          {s.saldo > 0n && (
                            <form action={baixarAReceber}>
                              <input type="hidden" name="contraparteId" value={s.id} />
                              <Button
                                size="sm"
                                variant="outline"
                                title="Desistir de cobrar (vira despesa)"
                              >
                                Baixar
                              </Button>
                            </form>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Gerenciar contrapartes</CardTitle>
            </CardHeader>
            <CardContent>
              <ContrapartesCrud contrapartes={todasContrapartes} />
            </CardContent>
          </Card>
        </div>

        <div className="xl:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle>Registrar reembolso recebido</CardTitle>
            </CardHeader>
            <CardContent>
              <ReembolsoForm contrapartes={saldos} destinos={destinos} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
