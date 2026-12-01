/**
 * Conciliação (S11/I3): "o banco é a verdade". Mostra o saldo DERIVADO de cada
 * conta e permite informar o saldo REAL; a divergência vira um lançamento de
 * ajuste (a 1ª conciliação a partir de zero é o saldo inicial).
 */
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { getVisao } from "@/lib/dal";
import { saldosReais } from "@/server/reconciliation";
import { formatBRL } from "@/domain/money";
import { conciliar } from "./actions";

export const dynamic = "force-dynamic";

export default async function ConciliacaoPage() {
  const { contas: visao } = await getVisao();
  const contas = await saldosReais(visao);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Conciliação"
        description="Digite o saldo que o app do banco mostra. Se não bater, a diferença vira um ajuste registrado. Na primeira vez, define o saldo inicial."
      />

      <Card className="max-w-2xl">
        <CardContent>
          {contas.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              Nenhuma conta cadastrada.
            </p>
          ) : (
            <ul className="flex flex-col">
              {contas.map((c, i) => (
                <li key={c.id}>
                  {i > 0 && <Separator />}
                  <div className="flex items-center justify-between gap-3 py-3">
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">{c.name}</span>
                      <span className="text-muted-foreground text-xs tabular-nums">
                        derivado: {formatBRL(c.saldo)}
                      </span>
                    </div>
                    <form action={conciliar} className="flex items-center gap-2">
                      <input type="hidden" name="accountId" value={c.id} />
                      <Input
                        name="saldoReal"
                        inputMode="decimal"
                        placeholder="saldo real"
                        className="w-32 text-right"
                      />
                      <Button size="sm">Conciliar</Button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
