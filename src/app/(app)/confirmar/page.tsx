/**
 * Fila de confirmação (S12/I7): lançamentos parseados aguardando aprovação.
 * Nada entra no ledger sem confirmação. Despesas pedem categoria; transferências,
 * renda e IOF são mapeadas automaticamente; pagamento de fatura (lado do cartão)
 * é espelho do extrato da conta → descartar.
 */
import { LogoMarca } from "@/components/logo-marca";
import { chaveLogoDev, logoUrl } from "@/lib/marca";
import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { NativeSelect } from "@/components/native-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ContaSelo } from "@/components/conta-selo";
import { Money } from "@/components/money";
import { verifySession } from "@/lib/dal";
import { listLeafCategories, listSpendableAccounts } from "@/server/catalog";
import { listPendingStagingComFixos } from "@/server/staging";
import { confirmarLancamento, descartarLancamento } from "./actions";

export const dynamic = "force-dynamic";

function fmtData(d: Date): string {
  return d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

const ORIGEM: Record<string, string> = {
  "nubank-conta": "extrato",
  "nubank-fatura": "fatura",
  sicredi: "extrato",
  "agente-conta": "proposto por agente",
  "agente-cartao": "proposto por agente",
};

export default async function ConfirmarPage() {
  const chaveLogo = chaveLogoDev();
  await verifySession();
  const [pendentes, categorias, contas] = await Promise.all([
    listPendingStagingComFixos(),
    listLeafCategories(),
    listSpendableAccounts(),
  ]);
  const contaPorId = new Map(contas.map((c) => [c.id, c]));

  return (
    <>
      <PageHeader
        title="Confirmação"
        description="Lançamentos importados esperam sua revisão antes de contar no saldo."
      >
        {pendentes.length > 0 && (
          <span className="bg-commitment-soft text-commitment rounded-full px-3 py-1 text-sm font-medium">
            {pendentes.length} pendente{pendentes.length > 1 ? "s" : ""}
          </span>
        )}
      </PageHeader>

      {pendentes.length === 0 ? (
        <div className="bg-card ring-foreground/8 rounded-2xl p-8 text-center ring-1">
          <p className="font-medium">Tudo revisado.</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Quando importar um extrato, os lançamentos aparecem aqui.{" "}
            <Link href="/importar" className="text-foreground underline underline-offset-4">
              Importar extrato
            </Link>
          </p>
        </div>
      ) : (
        <ul className="flex max-w-3xl flex-col gap-3">
          {pendentes.map((s) => {
            const conta = contaPorId.get(s.accountId);
            const isFaturaPagamento = s.source === "nubank-fatura" && s.tipo === "pagamento";
            const isPagamentoFaturaConta =
              s.source !== "nubank-fatura" && s.amount < 0n && /pagamento de fatura/i.test(s.description);
            const needsCategory =
              (s.source !== "nubank-fatura" && s.amount < 0n && !isPagamentoFaturaConta) ||
              (s.source === "nubank-fatura" && s.tipo === "compra");
            const pendenteFixo = s.coincidenciasFixo.find((c) => !c.lancadoNoMes);
            const duplicataFixo = s.coincidenciasFixo.find((c) => c.lancadoNoMes);
            const podeVincular =
              needsCategory && s.coincidenciasFixo.some((c) => !c.lancadoNoMes);

            return (
              <li key={s.id} className="bg-card ring-foreground/8 flex flex-col gap-3 rounded-2xl p-4 ring-1">
                <div className="flex items-start gap-3">
                  <LogoMarca
                    src={s.amount < 0n ? logoUrl(s.description, chaveLogo) : null}
                    className="size-8"
                  >
                    <ContaSelo
                      institution={conta?.institution ?? null}
                      name={conta?.name ?? s.source}
                      className="size-8 rounded-lg text-[10px]"
                    />
                  </LogoMarca>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium break-words">{s.description}</p>
                    <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span>{fmtData(s.occurredOn)}</span>
                      <span>·</span>
                      <span>
                        {conta?.name ?? "conta removida"} ({ORIGEM[s.source] ?? s.source})
                      </span>
                      {s.installmentNumero && (
                        <Badge variant="secondary">
                          parcela {s.installmentNumero}/{s.installmentTotal}
                        </Badge>
                      )}
                      {isFaturaPagamento && <Badge variant="secondary">já vem pelo extrato</Badge>}
                    </p>
                    {pendenteFixo && (
                      <p className="text-muted-foreground mt-1 text-xs">
                        Coincide com o fixo pendente <span className="text-foreground">{pendenteFixo.descricao}</span>
                        {pendenteFixo.proximidade === "proximo" ? " (valor próximo)" : ""}. Vincule para
                        marcar o fixo como lançado neste mês.
                      </p>
                    )}
                    {duplicataFixo && (
                      <p className="text-commitment mt-1 text-xs">
                        Possível duplicidade: o fixo {duplicataFixo.descricao} já foi lançado neste mês.
                      </p>
                    )}
                  </div>
                  <Money
                    value={s.amount}
                    sinal
                    className={`text-sm font-medium ${s.amount > 0n ? "text-positive" : ""}`}
                  />
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
                  {!isFaturaPagamento && (
                    <form action={confirmarLancamento} className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
                      <input type="hidden" name="id" value={s.id} />
                      {needsCategory && (
                        /* Pré-seleciona a sugestão da IA local; a decisão é sua (I7). */
                        <NativeSelect
                          name="categoriaId"
                          required={!pendenteFixo}
                          aria-label="Categoria"
                          className="sm:w-56"
                          defaultValue={s.suggestedCategoryId ?? ""}
                        >
                          <option value="">
                            {pendenteFixo ? "Categoria do fixo, se vincular" : "Escolha a categoria"}
                          </option>
                          {categorias.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </NativeSelect>
                      )}
                      {podeVincular && (
                        <NativeSelect
                          name="fixoId"
                          aria-label="Vincular a um fixo"
                          className="sm:w-56"
                          defaultValue={pendenteFixo?.fixoId ?? ""}
                        >
                          <option value="">Não vincular a fixo</option>
                          {s.coincidenciasFixo
                            .filter((c) => !c.lancadoNoMes)
                            .map((c) => (
                              <option key={c.fixoId} value={c.fixoId}>
                                Vincular: {c.descricao}
                              </option>
                            ))}
                        </NativeSelect>
                      )}
                      <Button>Confirmar</Button>
                    </form>
                  )}
                  <form action={descartarLancamento} className="flex">
                    <input type="hidden" name="id" value={s.id} />
                    <Button variant="ghost" className="text-muted-foreground flex-1">
                      Descartar
                    </Button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
