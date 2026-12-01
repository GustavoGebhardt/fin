/**
 * Faturas: fatura aberta por cartão (S8), status (aberta/fechada/parcial/paga — S9)
 * e linha do tempo de vencimentos (S7). Vencimento DERIVADO do ciclo (R1).
 */
import { ChevronRight } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { ContaSelo } from "@/components/conta-selo";
import { Money } from "@/components/money";
import { Badge } from "@/components/ui/badge";
import { getVisao } from "@/lib/dal";
import { faturasPorCartao } from "@/server/billing";
import { listSpendableAccounts } from "@/server/catalog";
import type { FaturaComStatus, StatusFatura } from "@/domain/billing";
import { PagarFaturaForm } from "./pagar-fatura-form";

export const dynamic = "force-dynamic";

function fmtData(d: Date): string {
  return d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

const statusVariant: Record<
  StatusFatura,
  { txt: string; cls: string }
> = {
  aberta: { txt: "Aberta", cls: "bg-secondary text-secondary-foreground" },
  fechada: { txt: "Fechada, a pagar", cls: "bg-commitment-soft text-commitment" },
  parcial: { txt: "Paga em parte", cls: "bg-commitment-soft text-commitment" },
  paga: { txt: "Paga", cls: "bg-accent text-accent-foreground" },
};

type FaturaDoCartao = FaturaComStatus & { cartao: string };

function LinhaFatura({ f }: { f: FaturaDoCartao }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <div className="bg-muted flex w-12 shrink-0 flex-col items-center rounded-xl py-1.5 leading-none">
        <span className="text-base font-semibold">{f.vencimento.getUTCDate()}</span>
        <span className="text-muted-foreground text-[10px] uppercase">
          {f.vencimento.toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", "")}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{f.cartao}</p>
        <Badge className={statusVariant[f.status].cls}>{statusVariant[f.status].txt}</Badge>
      </div>
      <Money value={f.total} className="text-sm font-medium" />
    </li>
  );
}

export default async function FaturasPage() {
  const { contas: visao } = await getVisao();
  const [cartoes, contas] = await Promise.all([
    faturasPorCartao(visao),
    listSpendableAccounts(),
  ]);

  const timeline: FaturaDoCartao[] = cartoes
    .flatMap((c) => c.faturas.map((f) => ({ ...f, cartao: c.nome })))
    .sort((a, b) => a.vencimento.getTime() - b.vencimento.getTime());
  // "Próximos" são só as que ainda pedem ação; as pagas viram histórico.
  const aVencer = timeline.filter((f) => f.status !== "paga");
  const pagas = timeline.filter((f) => f.status === "paga").reverse();

  const contasCorrentes = contas.filter((c) => c.kind === "corrente");
  const cartoesParaPagar = contas.filter((c) => c.kind === "cartao");

  const instituicao = new Map(contas.map((c) => [c.id, c.institution]));

  return (
    <>
      <PageHeader
        title="Faturas"
        description="Quanto está em aberto em cada cartão, quando vence e o que já foi pago."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cartoes.length === 0 && (
          <p className="text-muted-foreground border-border rounded-2xl border border-dashed p-6 text-sm sm:col-span-2">
            Nenhuma compra no crédito ainda.
          </p>
        )}
        {cartoes.map((c) => {
          const aberta = c.faturas.find((f) => f.status === "aberta");
          return (
            <section key={c.id} className="bg-card ring-foreground/8 flex flex-col gap-4 rounded-2xl p-5 ring-1">
              <div className="flex items-center gap-3">
                <ContaSelo institution={instituicao.get(c.id) ?? null} name={c.nome} />
                <h2 className="text-base font-semibold">{c.nome}</h2>
              </div>
              {aberta ? (
                <div>
                  <p className="text-muted-foreground text-xs">Fatura aberta</p>
                  <Money value={aberta.total} display className="text-4xl font-semibold" />
                  <p className="text-muted-foreground mt-1 text-xs">
                    Fecha {fmtData(aberta.fechamento)} · vence {fmtData(aberta.vencimento)}
                  </p>
                </div>
              ) : (
                <p className="text-muted-foreground text-sm">Sem fatura aberta.</p>
              )}
            </section>
          );
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        {timeline.length > 0 && (
          <section className="flex flex-col gap-3 xl:col-span-7">
            <h2 className="text-lg font-semibold">Próximos vencimentos</h2>
            {aVencer.length > 0 ? (
              <ul className="bg-card ring-foreground/8 divide-y overflow-hidden rounded-2xl ring-1">
                {aVencer.map((f) => (
                  <LinhaFatura key={`${f.cartao}-${f.vencimento.toISOString()}`} f={f} />
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground border-border rounded-2xl border border-dashed p-5 text-sm">
                Nada a vencer — todas as faturas fechadas estão pagas.
              </p>
            )}
            {pagas.length > 0 && (
              <details className="group">
                <summary className="text-muted-foreground hover:text-foreground flex cursor-pointer list-none items-center gap-1.5 rounded-md py-1 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                  <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
                  Já pagas ({pagas.length})
                </summary>
                <ul className="bg-card ring-foreground/8 mt-2 divide-y overflow-hidden rounded-2xl ring-1">
                  {pagas.map((f) => (
                    <LinhaFatura key={`${f.cartao}-${f.vencimento.toISOString()}`} f={f} />
                  ))}
                </ul>
              </details>
            )}
          </section>
        )}

        {cartoesParaPagar.length > 0 && (
          <section className="bg-card ring-foreground/8 flex flex-col gap-4 rounded-2xl p-5 ring-1 xl:col-span-5 xl:self-start">
            <h2 className="text-lg font-semibold">Pagar fatura</h2>
            <PagarFaturaForm cartoes={cartoesParaPagar} contas={contasCorrentes} />
          </section>
        )}
      </div>
    </>
  );
}
