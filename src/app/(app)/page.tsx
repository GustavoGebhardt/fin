/**
 * Início (S1). O número que importa é o LIVRE DE VERDADE (R5), mostrado com a
 * própria prova: a conta inteira em uma linha (nas contas − fatura − parcelas)
 * e a régua em que só o lima é dinheiro livre. Tudo recortado pela visão
 *.
 */
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";

import { ContaSelo, Titulares } from "@/components/conta-selo";
import { IconeLancamento } from "@/components/icone-categoria";
import { LogoMarca } from "@/components/logo-marca";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { getVisao } from "@/lib/dal";
import { chaveLogoDev, logoUrl } from "@/lib/marca";
import { faturasPorCartao } from "@/server/billing";
import { listContasReais } from "@/server/catalog";
import { listEntries, listLancamentosResumo } from "@/server/entries";
import { totalParcelasFuturas } from "@/server/installments";
import { recurringComStatusMes } from "@/server/recurring";
import { countPendingStaging } from "@/server/staging";
import { FUSO, hojeIso } from "@/domain/dates";
import { sum, ZERO, type Cents } from "@/domain/money";
import { dividaDeCartao, livreDeVerdade, saldoContasCorrentes } from "@/domain/views";

import { LancamentoAcoes } from "./_components/lancamento-acoes";

// Dado financeiro é dinâmico por padrão — sem cache agressivo.
export const dynamic = "force-dynamic";

const kindLabel = { corrente: "Conta", cartao: "Cartão", investimento: "Investimento" } as const;

/** Fração (0–100) de `parte` sobre `total`, para a largura dos segmentos. */
function pct(parte: Cents, total: Cents): number {
  if (total <= ZERO || parte <= ZERO) return 0;
  return Math.min(100, Number((parte * 10000n) / total) / 100);
}

const DIA = 86_400_000;

function rotuloDoDia(iso: string, hoje: string): string {
  if (iso === hoje) return "Hoje";
  const d = new Date(`${iso}T12:00:00Z`);
  const ontem = new Date(`${hoje}T12:00:00Z`);
  ontem.setUTCDate(ontem.getUTCDate() - 1);
  if (iso === ontem.toISOString().slice(0, 10)) return "Ontem";
  return d.toLocaleDateString("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "");
}

function emQuantosDias(vencimento: Date, hoje: string): string {
  const dias = Math.round((vencimento.getTime() - new Date(`${hoje}T00:00:00Z`).getTime()) / DIA);
  if (dias < 0) return `venceu há ${-dias} ${-dias === 1 ? "dia" : "dias"}`;
  if (dias === 0) return "vence hoje";
  if (dias === 1) return "vence amanhã";
  return `vence em ${dias} dias`;
}

/** Um termo da conta do livre: valor grande, rótulo embaixo. */
function Termo({ rotulo, valor, marca }: { rotulo: string; valor: Cents; marca: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <Money value={valor} className="block text-base font-medium sm:text-lg" />
      <p className="text-muted-foreground mt-0.5 flex items-center gap-1.5 text-xs">
        {marca}
        {rotulo}
      </p>
    </div>
  );
}

function Operador({ children }: { children: string }) {
  return (
    <span aria-hidden className="text-muted-foreground/70 self-start pt-0.5 text-lg font-light">
      {children}
    </span>
  );
}

const hachura =
  "repeating-linear-gradient(135deg, color-mix(in oklab, var(--foreground) 45%, transparent) 0 1.5px, transparent 1.5px 4px)";

export default async function InicioPage() {
  const { contas: visao } = await getVisao();
  const [entries, parcelas, pendentes, lancamentos, contas, cartoes, fixos] = await Promise.all([
    listEntries(visao),
    totalParcelasFuturas(visao),
    countPendingStaging(),
    listLancamentosResumo(visao, 30),
    listContasReais({ contas: visao }),
    faturasPorCartao(visao),
    recurringComStatusMes(undefined, visao),
  ]);

  const livre = livreDeVerdade(entries, parcelas);
  const correntes = saldoContasCorrentes(entries);
  const fatura = dividaDeCartao(entries);
  const negativo = livre < ZERO;
  const fixosPendentes = fixos.filter((f) => f.vigenteNoMes && !f.lancado);
  const valorFixosPendentes = sum(fixosPendentes.map((f) => f.amount));

  const hoje = hojeIso();
  const dataExtenso = new Date().toLocaleDateString("pt-BR", {
    timeZone: FUSO,
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const chaveLogo = chaveLogoDev();

  const vencimentos = cartoes
    .flatMap((c) => c.faturas.filter((f) => f.status !== "paga").map((f) => ({ ...f, cartao: c.nome })))
    .sort((a, b) => a.vencimento.getTime() - b.vencimento.getTime())
    .slice(0, 3);

  const grupos = new Map<string, typeof lancamentos>();
  for (const l of lancamentos) {
    const k = l.occurredOn.toISOString().slice(0, 10);
    grupos.set(k, [...(grupos.get(k) ?? []), l]);
  }

  return (
    <>
      {/* 1ª dobra: o número e a sua prova. */}
      <section aria-labelledby="livre-titulo" className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-14">
        <div className="flex min-w-0 flex-col">
          <p className="text-muted-foreground text-sm first-letter:uppercase">{dataExtenso}</p>
          <h1 id="livre-titulo" className="mt-6 flex items-center gap-2 text-sm font-medium tracking-normal">
            <span className="ring-livre" aria-hidden />
            Livre de verdade
          </h1>
          <p
            className={`mt-2 text-[3.25rem] leading-[0.95] sm:text-[5.25rem] ${negativo ? "text-destructive" : ""}`}
          >
            <Money value={livre} display />
          </p>
          <p className="text-muted-foreground mt-4 max-w-md text-[15px] text-pretty">
            {negativo
              ? "Os compromissos já passam do que há nas contas."
              : "O que sobra nas contas depois da fatura e das parcelas que já têm dono."}
          </p>
          {fixosPendentes.length > 0 && (
            <Link
              href="/previsao"
              className="text-muted-foreground hover:text-foreground mt-3 inline-flex max-w-md flex-col text-sm"
            >
              <span>
                {fixosPendentes.length} fixo{fixosPendentes.length > 1 ? "s" : ""} ainda a lançar neste
                mês · <Money value={valorFixosPendentes} className="text-foreground" />
              </span>
              <span className="text-xs">
                O livre de verdade ainda não desconta estes fixos; em Mês, o livre para o variável já
                desconta.
              </span>
            </Link>
          )}

          {/* A prova: a régua e a conta. */}
          <div className="mt-9" aria-hidden>
            <div className="bg-muted flex h-2 w-full gap-0.5 overflow-hidden rounded-full">
              <div className="bg-lime h-full rounded-full" style={{ width: `${pct(livre, correntes)}%` }} />
              <div className="bg-foreground h-full rounded-full" style={{ width: `${pct(fatura, correntes)}%` }} />
              <div className="h-full rounded-full" style={{ width: `${pct(parcelas, correntes)}%`, background: hachura }} />
            </div>
          </div>
          <div className="mt-5 grid grid-cols-[1fr_auto_1fr_auto_1fr] items-start gap-x-3 sm:gap-x-6">
            <Termo
              rotulo="Nas contas"
              valor={correntes}
              marca={<span className="border-foreground/40 size-2 rounded-full border" />}
            />
            <Operador>−</Operador>
            <Termo rotulo="Fatura" valor={fatura} marca={<span className="bg-foreground size-2 rounded-full" />} />
            <Operador>−</Operador>
            <Termo
              rotulo="Parcelas"
              valor={parcelas}
              marca={<span className="size-2 rounded-full" style={{ background: hachura }} />}
            />
          </div>
        </div>

        {/* Coluna do que vem: vencimentos e pendências. */}
        <aside className="flex flex-col gap-8 lg:border-l lg:pl-10" aria-label="O que vem por aí">
          <div>
            <div className="flex items-baseline justify-between">
              <h2 className="text-[15px]">Próximos vencimentos</h2>
              <Link href="/faturas" className="text-muted-foreground hover:text-foreground text-xs">
                Faturas
              </Link>
            </div>
            {vencimentos.length === 0 ? (
              <p className="text-muted-foreground mt-3 text-sm">Nenhuma fatura a pagar.</p>
            ) : (
              <ul className="mt-3 divide-y border-y">
                {vencimentos.map((f) => (
                  <li key={`${f.cartao}-${f.vencimento.toISOString()}`} className="flex items-baseline justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{f.cartao}</p>
                      <p className="text-muted-foreground text-xs">
                        {f.status === "aberta" ? "aberta · " : ""}
                        {emQuantosDias(f.vencimento, hoje)}
                      </p>
                    </div>
                    <Money value={f.total} className="text-sm font-medium" />
                  </li>
                ))}
              </ul>
            )}
          </div>

          {pendentes > 0 && (
            <Link
              href="/confirmar"
              className="group hover:bg-muted/60 focus-visible:ring-ring/40 -mx-3 flex items-center gap-3 rounded-md px-3 py-2.5 outline-none focus-visible:ring-3"
            >
              <span className="bg-foreground text-background flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums">
                {pendentes}
              </span>
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-medium">Para confirmar</span>
                <span className="text-muted-foreground block text-xs">
                  Importados, ainda fora do saldo.
                </span>
              </span>
              <ArrowRight className="text-muted-foreground group-hover:text-foreground size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
        </aside>
      </section>

      {/* Lançamentos + contas. */}
      <div className="grid gap-12 border-t pt-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-14">
        <section aria-labelledby="lanc-titulo" className="min-w-0">
          <div className="flex items-baseline justify-between">
            <h2 id="lanc-titulo" className="text-xl">
              Lançamentos
            </h2>
            <Link
              href="/lancar"
              className="text-muted-foreground hover:text-foreground hidden items-center gap-1 text-sm md:inline-flex"
            >
              Novo <ArrowUpRight className="size-3.5" />
            </Link>
          </div>

          {lancamentos.length === 0 ? (
            <div className="mt-4 border-y py-10 text-center">
              <p className="font-medium">Nenhum lançamento ainda.</p>
              <p className="text-muted-foreground mt-1 text-sm">
                Registre uma despesa ou importe um extrato para começar.
              </p>
              <div className="mt-5 flex justify-center gap-2">
                <Button asChild>
                  <Link href="/lancar">Lançar despesa</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/importar">Importar extrato</Link>
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4">
              {[...grupos.entries()].map(([dia, itens]) => (
                <div key={dia} className="grid border-t sm:grid-cols-[5.5rem_minmax(0,1fr)]">
                  <p className="text-muted-foreground pt-3.5 pb-1 text-xs font-medium sm:pb-0">
                    {rotuloDoDia(dia, hoje)}
                  </p>
                  <ul className="divide-y">
                    {itens.map((l) => {
                      const riscado = l.isReversal || l.isReversed;
                      return (
                        <li key={l.id} className="flex items-center gap-3 py-2.5">
                          <LogoMarca src={l.tipo === "despesa" ? logoUrl(l.memo, chaveLogo) : null}>
                            <IconeLancamento tipo={l.tipo} categoria={l.categoria} className="size-8" />
                          </LogoMarca>
                          <div className="min-w-0 flex-1">
                            <p className={`truncate text-sm font-medium ${riscado ? "text-muted-foreground line-through" : ""}`}>
                              {l.memo}
                            </p>
                            <p className="text-muted-foreground truncate text-xs">
                              {[
                                l.isReversal ? "estorno" : l.isReversed ? "estornado" : l.categoria,
                                l.autor && `por ${l.autor.split(" ")[0]}`,
                              ]
                                .filter(Boolean)
                                .join(" · ") || (l.tipo === "renda" ? "renda" : "movimento")}
                            </p>
                          </div>
                          {/* Movimento entre contas (fatura, aporte) não é gasto: sem sinal. */}
                          <Money
                            value={l.tipo === "despesa" ? -l.valor : l.valor}
                            sinal={l.tipo === "renda"}
                            className={`text-sm ${l.tipo === "renda" ? "text-positive font-medium" : l.tipo === "movimento" ? "text-muted-foreground" : "font-medium"} ${riscado ? "text-muted-foreground line-through" : ""}`}
                          />
                          {!riscado ? (
                            <LancamentoAcoes id={l.id} editavel={l.isEditable} />
                          ) : (
                            <span className="w-8" />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside aria-labelledby="contas-titulo" className="min-w-0">
          <div className="flex items-baseline justify-between">
            <h2 id="contas-titulo" className="text-xl">
              Contas
            </h2>
            <Link href="/contas" className="text-muted-foreground hover:text-foreground text-sm">
              Gerenciar
            </Link>
          </div>
          {contas.length === 0 ? (
            <Link href="/contas" className="text-muted-foreground mt-4 block border-y py-6 text-sm">
              Cadastre suas contas e cartões para ver os saldos aqui.
            </Link>
          ) : (
            <ul className="mt-4 divide-y border-y">
              {contas.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-3">
                  <ContaSelo institution={c.institution} name={c.name} className="size-8" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{c.name}</p>
                    <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                      {kindLabel[c.kind]}
                      {c.kind === "cartao" && " · em aberto"}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Money value={c.saldo} className="text-sm font-medium" />
                    <Titulares titulares={c.titulares} className="scale-90" />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </>
  );
}
