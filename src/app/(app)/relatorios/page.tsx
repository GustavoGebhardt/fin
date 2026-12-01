/**
 * Relatórios: gasto por categoria (S3) e espelho dos eixos (S4).
 * Server Component: autz pela DAL, agrega do Postgres, computa o espelho no domínio.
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
import { gastoPorCategoria, totalIof } from "@/server/reporting";
import { espelhoEixos } from "@/domain/views";
import { formatBRL } from "@/domain/money";

export const dynamic = "force-dynamic";

function pct(part: bigint, total: bigint): number {
  if (total <= 0n) return 0;
  return Number((part * 10000n) / total) / 100;
}

function Barra({
  label,
  valor,
  total,
  cor,
}: {
  label: string;
  valor: bigint;
  total: bigint;
  cor: string;
}) {
  const p = pct(valor, total);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {formatBRL(valor)} · {p.toFixed(0)}%
        </span>
      </div>
      <div className="bg-muted h-2 w-full overflow-hidden rounded-full">
        <div className={`h-full ${cor}`} style={{ width: `${p}%` }} />
      </div>
    </div>
  );
}

export default async function RelatoriosPage() {
  const { contas: visao } = await getVisao();
  const [itens, iof] = await Promise.all([gastoPorCategoria(visao), totalIof(visao)]);
  const espelho = espelhoEixos(itens);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Relatórios"
        description="Para onde o dinheiro foi: por categoria e por tipo de gasto."
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* S4 — Espelho dos eixos */}
        <Card className="xl:col-span-5">
          <CardHeader>
            <CardTitle>Espelho dos eixos</CardTitle>
            <CardDescription>total {formatBRL(espelho.total)}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <Barra label="Necessidade" valor={espelho.necessidade} total={espelho.total} cor="bg-emerald-600" />
              <Barra label="Supérfluo" valor={espelho.superfluo} total={espelho.total} cor="bg-amber-500" />
            </div>
            <div className="flex flex-col gap-3">
              <Barra label="Fixo" valor={espelho.fixo} total={espelho.total} cor="bg-sky-600" />
              <Barra label="Variável" valor={espelho.variavel} total={espelho.total} cor="bg-violet-500" />
            </div>
          </CardContent>
        </Card>

        {/* S3 — Gasto por categoria */}
        <Card className="xl:col-span-7">
          <CardHeader>
            <CardTitle>Gasto por categoria</CardTitle>
            {iof !== 0n && (
              <CardDescription>
                IOF acumulado (à parte — R8): {formatBRL(iof)}
              </CardDescription>
            )}
          </CardHeader>
          <CardContent>
            {itens.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                Sem gastos lançados ainda.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Eixos</TableHead>
                    <TableHead className="text-right">Líquido</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {itens.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>{c.name}</TableCell>
                      <TableCell>
                        <span className="flex gap-1">
                          <Badge variant="outline">{c.valor}</Badge>
                          <Badge variant="outline">{c.tempo}</Badge>
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatBRL(c.total)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
