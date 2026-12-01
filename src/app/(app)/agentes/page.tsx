/**
 * Conectar um agente: guia de configuração do servidor MCP por
 * cliente, o que o agente pode fazer, as garantias de segurança e os agentes
 * que o usuário já autorizou (com desconexão).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight,
  Bot,
  Inbox,
  KeyRound,
  LineChart,
  PenLine,
  Plug,
  Settings2,
  ShieldCheck,
  TriangleAlert,
  UserRoundCheck,
} from "lucide-react";

import { BotaoCopiar, Trecho } from "@/components/copiar";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { verifySession } from "@/lib/dal";
import { appUrl } from "@/lib/env";
import { listAgentesConectados } from "@/server/agentes";

import { desconectar } from "./actions";

export const dynamic = "force-dynamic";

const quando = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** Passo numerado de um guia, com a linha que liga ao próximo. */
function Passo({ n, titulo, children }: { n: number; titulo: string; children?: ReactNode }) {
  return (
    <li className="group/passo relative flex gap-4 pb-7 last:pb-0">
      <span
        aria-hidden
        className="bg-border absolute top-9 bottom-1 left-[15px] w-px group-last/passo:hidden"
      />
      <span className="bg-accent text-accent-foreground ring-background relative flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ring-4">
        {n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2.5 pt-1">
        <p className="font-medium">{titulo}</p>
        {children && (
          <div className="text-muted-foreground flex flex-col gap-3 text-sm text-pretty">
            {children}
          </div>
        )}
      </div>
    </li>
  );
}

/** Caminho de menu ("Configurações → Conectores"). */
function Menu({ children }: { children: ReactNode }) {
  return (
    <span className="bg-muted text-foreground rounded-md px-1.5 py-0.5 text-[13px] font-medium whitespace-nowrap">
      {children}
    </span>
  );
}

const CAPACIDADES = [
  {
    icon: LineChart,
    titulo: "Consultar",
    texto: "Livre de verdade, saldos, faturas, relatórios por categoria e parcelamentos.",
    exemplo: "Quanto ainda posso gastar este mês?",
  },
  {
    icon: PenLine,
    titulo: "Lançar",
    texto: "Despesas (parceladas ou divididas), renda, aportes, pagamento de fatura e fixos.",
    exemplo: "Lança 42,90 no iFood, cartão Nubank.",
  },
  {
    icon: Inbox,
    titulo: "Trazer da caixa de entrada",
    texto: "Lê seus e-mails de banco e propõe lançamentos — sem duplicar o que já trouxe.",
    exemplo: "Importa as compras da minha caixa desta semana.",
  },
  {
    icon: Settings2,
    titulo: "Manter a casa",
    texto: "Contas, categorias, contrapartes, projetos, conciliação e estornos.",
    exemplo: "Fecha o mês e me diz o que ficou pendente.",
  },
] as const;

const GARANTIAS = [
  {
    icon: KeyRound,
    titulo: "Entra com a sua conta",
    texto: "OAuth 2.1 com PKCE. O agente nunca vê sua senha; recebe um acesso que expira em 1 hora e se renova.",
  },
  {
    icon: UserRoundCheck,
    titulo: "Age em seu nome",
    texto: "Tudo o que ele lança aparece como seu, com a mesma visão e as mesmas regras das telas.",
  },
  {
    icon: Inbox,
    titulo: "Você confirma o que vem de fora",
    texto: "O que ele encontra nos e-mails vai para a Confirmação antes de contar no saldo.",
  },
  {
    icon: Plug,
    titulo: "Desconecta quando quiser",
    texto: "Abaixo, em Agentes conectados. O próximo uso pede login de novo.",
  },
] as const;

export default async function AgentesPage() {
  const { user } = await verifySession();
  const base = appUrl();
  const agentes = await listAgentesConectados(user.id);
  const endpoint = `${base}/api/mcp`;
  const publico = endpoint.startsWith("https://") && !/\/\/(localhost|127\.|\[::1\])/.test(endpoint);

  const cmdClaudeCode = `claude mcp add --transport http financeiro ${endpoint}`;
  const jsonGenerico = JSON.stringify(
    { mcpServers: { financeiro: { type: "http", url: endpoint } } },
    null,
    2,
  );

  return (
    <>
      <PageHeader
        title="Conectar um agente"
        description="Dê ao Claude (ou a qualquer assistente compatível com MCP) acesso às finanças da casa. Ele consulta, lança e organiza — e você continua no controle."
      />

      {/* Endereço do servidor + demonstração de uso. */}
      <section
        aria-labelledby="endpoint-titulo"
        className="bg-card ring-foreground/8 grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-3xl ring-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]"
      >
        <div className="flex min-w-0 flex-col gap-5 p-5 sm:p-7">
          <div className="flex items-center gap-2.5">
            <span className="bg-primary text-primary-foreground flex size-9 items-center justify-center rounded-xl">
              <Bot className="size-4.5" />
            </span>
            <div>
              <p id="endpoint-titulo" className="font-display text-lg leading-tight font-semibold">
                Servidor MCP do Financeiro
              </p>
              <p className="text-muted-foreground text-xs">Model Context Protocol · HTTP</p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-muted-foreground text-xs font-medium">Endereço do servidor</p>
            <div className="bg-background ring-foreground/10 flex items-center gap-2 rounded-xl py-1 pr-1 pl-3.5 ring-1">
              <code className="money min-w-0 flex-1 truncate text-sm">{endpoint}</code>
              <BotaoCopiar texto={endpoint} />
            </div>
          </div>

          <ul className="flex flex-wrap gap-2 text-xs">
            {["OAuth 2.1 + PKCE", "Registro automático do cliente", "Ferramentas, recursos e prompts"].map(
              (t) => (
                <li
                  key={t}
                  className="bg-accent/60 text-accent-foreground rounded-full px-2.5 py-1 font-medium"
                >
                  {t}
                </li>
              ),
            )}
          </ul>

          {!publico && (
            <div className="bg-commitment-soft flex gap-3 rounded-2xl p-4 text-sm">
              <TriangleAlert className="text-commitment mt-0.5 size-4 shrink-0" />
              <p className="text-pretty">
                <span className="font-medium">Este endereço só existe nesta máquina.</span>{" "}
                <span className="text-muted-foreground">
                  Funciona com o Claude Code aqui. Para o Claude na web, no app ou no celular, o
                  Financeiro precisa estar publicado com HTTPS (veja o guia de deploy).
                </span>
              </p>
            </div>
          )}
        </div>

        {/* Mini conversa: mostra o resultado antes da configuração. */}
        <div
          aria-hidden
          className="bg-muted/60 border-foreground/8 flex flex-col justify-center gap-3 border-t p-5 sm:p-7 lg:border-t-0 lg:border-l"
        >
          <div className="bg-primary text-primary-foreground ml-auto max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2 text-sm">
            Lança 42,90 no iFood, cartão Nubank.
          </div>
          <div className="flex items-center gap-2">
            <span className="bg-card ring-foreground/8 flex size-7 items-center justify-center rounded-full ring-1">
              <Bot className="size-3.5" />
            </span>
            <span className="bg-card ring-foreground/8 money inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] ring-1">
              <span className="bg-positive size-1.5 rounded-full" />
              lancar_despesa
            </span>
          </div>
          <div className="bg-card ring-foreground/8 max-w-[90%] rounded-2xl rounded-bl-md px-3.5 py-2.5 text-sm ring-1">
            Pronto: <span className="font-medium">iFood</span>, −R$ 42,90 em Restaurantes &amp;
            Delivery, no Nubank. O livre de verdade já foi atualizado.
          </div>
        </div>
      </section>

      {/* Guia por cliente. */}
      <section aria-labelledby="guia-titulo" className="flex flex-col gap-4">
        <div>
          <h2 id="guia-titulo" className="text-lg font-semibold">
            Passo a passo
          </h2>
          <p className="text-muted-foreground text-sm">Escolha onde você usa o assistente.</p>
        </div>

        <Tabs defaultValue={publico ? "claude" : "code"} className="gap-4">
          <TabsList className="h-10! w-full sm:w-fit">
            <TabsTrigger value="claude" className="px-3">
              Claude · web e app
            </TabsTrigger>
            <TabsTrigger value="code" className="px-3">
              Claude Code
            </TabsTrigger>
            <TabsTrigger value="outros" className="px-3">
              Outros
            </TabsTrigger>
          </TabsList>

          <div className="bg-card ring-foreground/8 rounded-3xl p-5 ring-1 sm:p-7">
            <TabsContent value="claude">
              <ol>
                <Passo n={1} titulo="Abra os conectores do Claude">
                  <p>
                    No claude.ai ou no app, vá em <Menu>Configurações</Menu> →{" "}
                    <Menu>Conectores</Menu> e clique em <Menu>Adicionar conector personalizado</Menu>.
                  </p>
                </Passo>
                <Passo n={2} titulo="Cole o endereço do Financeiro">
                  <p>
                    Dê o nome <span className="text-foreground font-medium">Financeiro</span> e use
                    este endereço:
                  </p>
                  <Trecho codigo={endpoint} />
                  {!publico && (
                    <p className="text-commitment">
                      O Claude acessa o conector pela internet: com este endereço local ele não
                      vai conseguir conectar.
                    </p>
                  )}
                </Passo>
                <Passo n={3} titulo="Autorize com a sua conta">
                  <p>
                    Clique em <Menu>Conectar</Menu>. Abre a tela de entrada do Financeiro: entre com
                    seu e-mail e senha e o Claude volta já autorizado.
                  </p>
                </Passo>
                <Passo n={4} titulo="Use numa conversa">
                  <p>
                    Ative o conector no menu de ferramentas do chat e peça, por exemplo,{" "}
                    <span className="text-foreground">“qual é meu livre de verdade?”</span>. Os
                    prompts prontos (<span className="money">fechar_mes</span>,{" "}
                    <span className="money">importar_caixa_de_entrada</span>) aparecem no mesmo menu.
                  </p>
                </Passo>
              </ol>
            </TabsContent>

            <TabsContent value="code">
              <ol>
                <Passo n={1} titulo="Adicione o servidor no terminal">
                  <Trecho codigo={cmdClaudeCode} linguagem="Terminal" />
                  <p>
                    Use <span className="money">--scope user</span> para ter o Financeiro em todos os
                    seus projetos.
                  </p>
                </Passo>
                <Passo n={2} titulo="Autentique">
                  <p>
                    Numa sessão do Claude Code, digite <span className="money text-foreground">/mcp</span>
                    , escolha <span className="text-foreground font-medium">financeiro</span> e{" "}
                    <Menu>Authenticate</Menu>. O navegador abre o login do Financeiro; ao entrar, a
                    sessão já fica autorizada.
                  </p>
                </Passo>
                <Passo n={3} titulo="Peça o que precisar">
                  <p>
                    Experimente{" "}
                    <span className="text-foreground">
                      “importa as compras da minha caixa desta semana”
                    </span>{" "}
                    — com um conector de e-mail ativo, ele lê as notificações do banco e manda tudo
                    para a sua Confirmação.
                  </p>
                </Passo>
              </ol>
            </TabsContent>

            <TabsContent value="outros">
              <ol>
                <Passo n={1} titulo="Use o transporte HTTP">
                  <p>
                    Qualquer cliente MCP com suporte a servidores remotos (Streamable HTTP) e OAuth
                    funciona. Na maioria, a configuração é assim:
                  </p>
                  <Trecho codigo={jsonGenerico} linguagem="JSON" />
                </Passo>
                <Passo n={2} titulo="Deixe o cliente descobrir o resto">
                  <p>
                    Na primeira chamada o servidor responde 401 e aponta para{" "}
                    <span className="money text-foreground">/.well-known/oauth-protected-resource</span>.
                    O cliente se registra sozinho e abre o login do Financeiro — não há chave para
                    copiar nem token para colar.
                  </p>
                </Passo>
              </ol>
            </TabsContent>
          </div>
        </Tabs>
      </section>

      {/* O que pode fazer + garantias. */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <section aria-labelledby="pode-titulo" className="flex flex-col gap-4">
          <h2 id="pode-titulo" className="text-lg font-semibold">
            O que o agente consegue fazer
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {CAPACIDADES.map((c) => (
              <li
                key={c.titulo}
                className="bg-card ring-foreground/8 flex flex-col gap-3 rounded-2xl p-5 ring-1"
              >
                <span className="bg-accent text-accent-foreground flex size-9 items-center justify-center rounded-xl">
                  <c.icon className="size-4.5" />
                </span>
                <div>
                  <p className="font-medium">{c.titulo}</p>
                  <p className="text-muted-foreground mt-1 text-sm text-pretty">{c.texto}</p>
                </div>
                <p className="border-foreground/8 text-muted-foreground mt-auto border-t pt-3 text-xs italic">
                  “{c.exemplo}”
                </p>
              </li>
            ))}
          </ul>
        </section>

        <aside
          aria-labelledby="seguranca-titulo"
          className="bg-card ring-foreground/8 flex flex-col gap-5 rounded-3xl p-5 ring-1 sm:p-6"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="text-primary size-5" />
            <h2 id="seguranca-titulo" className="text-lg font-semibold">
              Segurança
            </h2>
          </div>
          <ul className="flex flex-col gap-4">
            {GARANTIAS.map((g) => (
              <li key={g.titulo} className="flex gap-3">
                <g.icon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                <div>
                  <p className="text-sm font-medium">{g.titulo}</p>
                  <p className="text-muted-foreground mt-0.5 text-sm text-pretty">{g.texto}</p>
                </div>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      {/* Agentes já autorizados. */}
      <section aria-labelledby="conectados-titulo" className="flex flex-col gap-4">
        <h2 id="conectados-titulo" className="text-lg font-semibold">
          Agentes conectados
        </h2>
        {agentes.length === 0 ? (
          <div className="border-border text-muted-foreground flex flex-col items-center gap-2 rounded-3xl border border-dashed p-8 text-center text-sm">
            <Bot className="size-6" />
            <p>
              <span className="text-foreground font-medium">Nenhum agente conectado ainda.</span>
              <br />
              Siga o passo a passo acima — ele aparece aqui assim que você autorizar.
            </p>
          </div>
        ) : (
          <ul className="bg-card ring-foreground/8 divide-border divide-y overflow-hidden rounded-2xl ring-1">
            {agentes.map((a) => (
              <li key={a.clientId} className="flex items-center gap-3 px-4 py-3.5">
                <span className="bg-accent text-accent-foreground flex size-9 shrink-0 items-center justify-center rounded-xl">
                  <Bot className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate text-sm font-medium">
                    {a.nome}
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-px text-[11px] font-medium ${
                        a.ativo ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      <span
                        className={`size-1.5 rounded-full ${a.ativo ? "bg-positive" : "bg-muted-foreground"}`}
                      />
                      {a.ativo ? "Ativo" : "Expirado"}
                    </span>
                  </p>
                  <p className="text-muted-foreground truncate text-xs">
                    Conectado em {quando.format(a.conectadoEm)} · último acesso{" "}
                    {quando.format(a.ultimoAcesso)}
                  </p>
                </div>
                <form action={desconectar}>
                  <input type="hidden" name="clientId" value={a.clientId} />
                  <Button type="submit" variant="outline" size="sm">
                    Desconectar
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <p className="text-muted-foreground text-xs">
          Lançamentos feitos por agentes aparecem no{" "}
          <Link href="/" className="text-foreground inline-flex items-center gap-0.5 underline-offset-4 hover:underline">
            Início <ArrowRight className="size-3" />
          </Link>{" "}
          com o seu nome, e os vindos de e-mail ficam na{" "}
          <Link href="/confirmar" className="text-foreground underline-offset-4 hover:underline">
            Confirmação
          </Link>
          .
        </p>
      </section>
    </>
  );
}
