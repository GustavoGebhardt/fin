/**
 * Previsão do mês (S2): "R$ X já tem dono" (R6) + "R$ Y livre para o variável".
 * Piso fixo = fixos recorrentes ainda não lançados + parcelas do mês.
 */
import { Money } from "@/components/money";
import { PageHeader } from "@/components/page-header";
import { getVisao } from "@/lib/dal";
import { listLeafCategories, listSpendableAccounts } from "@/server/catalog";
import { listEntries } from "@/server/entries";
import { totalParcelasFuturas, parcelasDoMes } from "@/server/installments";
import { listRecurringExpenses, recurringComStatusMes } from "@/server/recurring";
import { livreDeVerdade } from "@/domain/views";
import { jaTemDono, livreParaOVariavel } from "@/domain/forecast";
import { sum, ZERO } from "@/domain/money";
import { FUSO } from "@/domain/dates";
import { FixoForm } from "./fixo-form";
import { FixosList, type FixoLinha } from "./fixos-list";

export const dynamic = "force-dynamic";

function serializar(r: Awaited<ReturnType<typeof recurringComStatusMes>>[number]): FixoLinha {
  return {
    id: r.id,
    description: r.description,
    amount: r.amount.toString(),
    amountKind: r.amountKind,
    dueDay: r.dueDay,
    note: r.note,
    startsAt: r.startsAt,
    active: r.active,
    categoryId: r.categoryId,
    categoryName: r.categoryName,
    accountId: r.accountId,
    accountName: r.accountName,
    accountKind: r.accountKind,
    titulares: r.titulares,
    vigenteNoMes: r.vigenteNoMes,
    lancado: r.lancado,
    faturado: r.faturado != null ? r.faturado.toString() : null,
    diferenca: r.diferenca != null ? r.diferenca.toString() : null,
  };
}

export default async function PrevisaoPage() {
  const { contas: visao } = await getVisao();
  const [entries, r4, recs, todos, parcMes, categorias, contas] = await Promise.all([
    listEntries(visao),
    totalParcelasFuturas(visao),
    recurringComStatusMes(undefined, visao),
    listRecurringExpenses({ incluirArquivados: true }),
    parcelasDoMes(undefined, visao),
    listLeafCategories(),
    listSpendableAccounts(),
  ]);

  const livre = livreDeVerdade(entries, r4);
  const fixosPendentes = sum(recs.filter((r) => r.vigenteNoMes && !r.lancado).map((r) => r.amount));
  const previsao = { livre, fixosPendentes, parcelasDoMes: parcMes };
  const dono = jaTemDono(previsao);
  const variavel = livreParaOVariavel(previsao);

  const mes = new Date().toLocaleDateString("pt-BR", { month: "long", timeZone: FUSO });
  const arquivados = todos.filter((r) => !r.active);

  return (
    <>
      <PageHeader
        title="Previsão do mês"
        description={`Quanto de ${mes} já está comprometido com fixos e parcelas, e quanto sobra para o resto.`}
      />

      <section className="bg-card ring-foreground/8 grid gap-5 rounded-3xl p-5 ring-1 sm:grid-cols-3 sm:p-7">
        <div className="sm:col-span-3">
          <p className="text-muted-foreground text-sm font-medium">Livre para o variável</p>
          <Money
            value={variavel}
            display
            className={`text-[2.5rem] leading-none font-semibold sm:text-5xl ${variavel < ZERO ? "text-destructive" : ""}`}
          />
          <p className="text-muted-foreground mt-2 text-sm">
            Mercado, delivery, lazer — o que não é fixo nem parcela.
          </p>
        </div>
        <div className="border-t pt-4 sm:border-t-0 sm:pt-0">
          <p className="text-muted-foreground text-xs">Livre de verdade</p>
          <Money value={livre} className="text-lg font-medium" />
        </div>
        <div className="sm:border-l sm:pl-5">
          <p className="text-muted-foreground text-xs">Fixos ainda a lançar</p>
          <Money value={-fixosPendentes} className="text-commitment text-lg font-medium" />
        </div>
        <div className="sm:border-l sm:pl-5">
          <p className="text-muted-foreground text-xs">Parcelas que vencem no mês</p>
          <Money value={-parcMes} className="text-commitment text-lg font-medium" />
        </div>
        <p className="text-muted-foreground text-xs sm:col-span-3">
          Já tem dono neste mês: <Money value={dono} className="text-foreground" />
        </p>
      </section>

      <div className="grid min-w-0 gap-6 xl:grid-cols-12">
        <section className="flex min-w-0 flex-col gap-3 xl:col-span-7">
          <h2 className="text-lg font-semibold">Fixos do mês</h2>
          <FixosList
            fixos={recs.map(serializar)}
            arquivados={arquivados.map(serializar)}
            categorias={categorias}
            contas={contas}
          />
        </section>

        <section className="bg-card ring-foreground/8 flex min-w-0 flex-col gap-4 rounded-2xl p-5 ring-1 xl:col-span-5 xl:self-start">
          <h2 className="text-lg font-semibold">Novo fixo</h2>
          <FixoForm categorias={categorias} contas={contas} />
        </section>
      </div>
    </>
  );
}
