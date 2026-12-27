/**
 * Servidor MCP do sistema: a porta para agentes OPERAREM as finanças
 * — ler a situação, lançar, propor o que acharam na caixa de entrada, manter
 * cadastros. Mesma regra das telas: toda escrita passa por `src/server/*`.
 *
 * Recursos do protocolo usados:
 * - tools (com anotações read-only/destrutivo/idempotente e saída estruturada);
 * - resources (guia do sistema, contas, categorias) e resource templates
 *   (lançamento e fatura por id) com autocompletar;
 * - prompts (rotinas prontas: caixa de entrada, fechar o mês, conciliar,
 *   lançar gasto) com autocompletar dos argumentos;
 * - instructions (o "manual" que o cliente injeta no contexto do agente).
 *
 * Um servidor por requisição (transporte sem sessão — src/app/api/mcp/route.ts),
 * sempre em nome de um usuário autenticado via OAuth.
 */
import "server-only";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { completable } from "@modelcontextprotocol/sdk/server/completable.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import { dataCivil, hoje, hojeIso } from "@/domain/dates";
import { jaTemDono, livreParaOVariavel } from "@/domain/forecast";
import { formatBRL, InvalidAmountError, parseReais, sum, type Cents } from "@/domain/money";
import { dividaDeCartao, livreDeVerdade, saldoContasCorrentes } from "@/domain/views";
import { appUrl } from "@/lib/env";
import { faturasPorCartao } from "@/server/billing";
import {
  archiveCategoria,
  listAllCategories,
  listAllCounterparties,
  listContasReais,
  setContaArchived,
  upsertCategoria,
  upsertConta,
  upsertContraparte,
} from "@/server/catalog";
import { estornarEntry, listEntries, listLancamentosResumo } from "@/server/entries";
import { listInstallmentPlans, parcelasDoMes, totalParcelasFuturas } from "@/server/installments";
import { criarConvite } from "@/server/invites";
import * as operacoes from "@/server/operacoes";
import { baixarAReceberDaContraparte, listCounterpartyBalances } from "@/server/receivables";
import { listRecurringExpenses, recurringComStatusMes } from "@/server/recurring";
import { gastoPorCategoria, gastoPorMes, totalIof } from "@/server/reporting";
import { saldosReais } from "@/server/reconciliation";
import {
  confirmStaging,
  discardStaging,
  listPendingStagingComFixos,
  setSuggestedCategory,
} from "@/server/staging";
import { custoPorTag, listTags } from "@/server/tags";
import { contasDosTitulares, listUsuarios, type ContasVisiveis } from "@/server/visao";

/** Quem está operando (dono do token OAuth). */
export type Ator = { id: string; name: string; role: string | null };

// ─── Formatos de entrada/saída ──────────────────────────────────────────────

/** Dinheiro na saída: centavos exatos + texto pronto para mostrar. */
function dinheiro(c: Cents) {
  return { centavos: Number(c), texto: formatBRL(c) };
}

const isoDia = (d: Date) => d.toISOString().slice(0, 10);

/** Valor em reais como TEXTO ("1.234,56", "1234.56") — nunca float. */
const reais = z
  .string()
  .min(1)
  .describe('Valor em reais como texto, ex.: "1.234,56" ou "89.90". Sem float.');

const dataIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe("Data civil YYYY-MM-DD (data da compra/ocorrência).");

const titulares = z
  .array(z.string())
  .optional()
  .describe(
    "Recorte da visão por titular (ids de usuário de listar_usuarios). Vazio/ausente = a casa toda.",
  );

class EntradaInvalida extends Error {}

function centavos(valor: string, campo = "valor"): Cents {
  try {
    return parseReais(valor);
  } catch (e) {
    if (e instanceof InvalidAmountError) throw new EntradaInvalida(`${campo} inválido: "${valor}"`);
    throw e;
  }
}

function positivo(valor: string, campo = "valor"): Cents {
  const c = centavos(valor, campo);
  if (c <= 0n) throw new EntradaInvalida(`${campo} deve ser positivo`);
  return c;
}

function dia(iso: string | undefined): Date | undefined {
  return iso ? dataCivil(iso) : undefined;
}

function ok(dados: Record<string, unknown>, resumo?: string): CallToolResult {
  const text = JSON.stringify(dados, null, 2);
  return {
    content: [{ type: "text", text: resumo ? `${resumo}\n\n${text}` : text }],
    structuredContent: dados,
  };
}

function falha(mensagem: string): CallToolResult {
  return { isError: true, content: [{ type: "text", text: mensagem }] };
}

/** Erros de regra/entrada viram resposta de erro para o agente corrigir. */
async function executar(fn: () => Promise<CallToolResult>): Promise<CallToolResult> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof EntradaInvalida || e instanceof RangeError) return falha(e.message);
    throw e;
  }
}

function deResultado<T extends object>(
  r: operacoes.Resultado<T>,
  resumo: string,
): CallToolResult {
  if ("error" in r) return falha(r.error);
  const dados = Object.fromEntries(
    Object.entries(r)
      .filter(([k]) => k !== "ok")
      .map(([k, v]) => [k, typeof v === "bigint" ? dinheiro(v) : v]),
  );
  return ok({ ok: true, ...dados }, resumo);
}

async function visaoDe(ids: string[] | undefined): Promise<ContasVisiveis> {
  if (!ids || ids.length === 0) return null;
  return contasDosTitulares(ids);
}

const LEITURA = { readOnlyHint: true, openWorldHint: false } as const;
const ESCRITA = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;

// ─── Instruções e guia ──────────────────────────────────────────────────────

const INSTRUCOES = `Sistema de finanças pessoais/da casa em partidas dobradas (ledger append-only, centavos exatos).

Como pensar:
- "Livre de verdade" = contas correntes − faturas em aberto − parcelas futuras comprometidas. É o número-topo (resumo_financeiro).
- Cartão é conta-passivo: a data em que sai do caixa é DERIVADA do ciclo (fechamento/vencimento). Nunca informe vencimento à mão.
- Investimento/aporte é transferência, nunca despesa. Reembolso/rateio nunca edita a despesa: lança-se o valor cheio e um a-receber abate.
- O banco é a verdade: use conciliar_conta com o saldo real informado pelo usuário.
- Lançamentos não se editam nem se apagam: corrige-se com estornar_lancamento e um novo lançamento.

Ao trazer dados da caixa de entrada do usuário:
- Arquivo de extrato/fatura (OFX/CSV) → importar_extrato com o conteúdo do arquivo (parser determinístico).
- Notificação de compra/Pix no corpo do e-mail → propor_lancamento com chave_externa = id da mensagem (não duplica).
- Ambos vão para a FILA DE CONFIRMAÇÃO: nada entra no saldo sem confirmação humana. Só use confirmar_pendente quando o usuário pedir explicitamente.

Valores: sempre texto em reais ("1.234,56"); a saída traz centavos exatos e texto formatado.`;

const GUIA = `# Guia do Fin

${INSTRUCOES}

## Mapa das ferramentas
- Situação: resumo_financeiro, listar_contas, ver_faturas, listar_lancamentos, relatorio_gastos, listar_fixos, listar_parcelamentos, listar_contrapartes, listar_pendentes.
- Lançar (vale direto no saldo, use quando o usuário mandar): lancar_despesa, registrar_renda, registrar_aporte, pagar_fatura, registrar_reembolso, lancar_fixo_do_mes, conciliar_conta.
- Trazer de fora (vai para a fila): importar_extrato, propor_lancamento, sugerir_categoria.
- Fila: confirmar_pendente, descartar_pendente.
- Corrigir: estornar_lancamento, baixar_a_receber.
- Cadastros: salvar_conta, arquivar_conta, salvar_categoria, arquivar_categoria, salvar_contraparte, criar_projeto, criar_fixo, editar_fixo, arquivar_fixo.
- Pessoas (admin): listar_usuarios, convidar_pessoa.

## Eixos das categorias
Cada categoria-folha tem dois eixos: valor (necessidade | superfluo) e tempo (fixo | variavel).
Categorias-grupo não recebem lançamento.`;

// ─── Servidor ───────────────────────────────────────────────────────────────

export function criarServidorMcp(ator: Ator): McpServer {
  const server = new McpServer(
    { name: "fin", title: "Fin", version: "1.0.0" },
    { instructions: INSTRUCOES, capabilities: { completions: {} } },
  );

  // Autocompletar compartilhado: ids de conta/categoria/cartão pelo nome.
  const completarConta = async (v: string | undefined, kinds?: string[]) => {
    const contas = await listContasReais();
    const q = (v ?? "").toLowerCase();
    return contas
      .filter((c) => !kinds || kinds.includes(c.kind))
      .filter((c) => c.id.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
      .map((c) => c.id)
      .slice(0, 20);
  };
  const completarCategoria = async (v: string | undefined) => {
    const cats = await listAllCategories();
    const q = (v ?? "").toLowerCase();
    return cats
      .filter((c) => c.valor != null && !c.archived)
      .filter((c) => c.id.includes(q) || c.name.toLowerCase().includes(q))
      .map((c) => c.id)
      .slice(0, 20);
  };

  // ── Leitura ─────────────────────────────────────────────────────────────

  server.registerTool(
    "resumo_financeiro",
    {
      title: "Resumo financeiro",
      description:
        "Livre de verdade, saldo nas contas, fatura em aberto, parcelas comprometidas, previsão do mês (piso fixo, já tem dono, livre para o variável) e quantos lançamentos esperam confirmação.",
      inputSchema: { titulares },
      annotations: LEITURA,
    },
    async ({ titulares: ids }) => {
      const visao = await visaoDe(ids);
      const [entries, parcelas, recs, parcMes, pendentes] = await Promise.all([
        listEntries(visao),
        totalParcelasFuturas(visao),
        recurringComStatusMes(hoje(), visao),
        parcelasDoMes(hoje(), visao),
        listPendingStagingComFixos(),
      ]);
      const livre = livreDeVerdade(entries, parcelas);
      const fixosPendentes = sum(recs.filter((r) => r.vigenteNoMes && !r.lancado).map((r) => r.amount));
      const previsao = { livre, fixosPendentes, parcelasDoMes: parcMes };
      return ok(
        {
          hoje: hojeIso(),
          livreDeVerdade: dinheiro(livre),
          nasContas: dinheiro(saldoContasCorrentes(entries)),
          faturaEmAberto: dinheiro(dividaDeCartao(entries)),
          parcelasFuturas: dinheiro(parcelas),
          previsaoDoMes: {
            fixosAindaNaoLancados: dinheiro(fixosPendentes),
            parcelasDoMes: dinheiro(parcMes),
            jaTemDono: dinheiro(jaTemDono(previsao)),
            livreParaOVariavel: dinheiro(livreParaOVariavel(previsao)),
          },
          pendentesDeConfirmacao: pendentes.length,
        },
        `Livre de verdade: ${formatBRL(livre)}`,
      );
    },
  );

  server.registerTool(
    "listar_contas",
    {
      title: "Listar contas",
      description: "Contas reais (corrente, cartão, investimento) com saldo derivado, banco, ciclo do cartão e titulares.",
      inputSchema: { titulares, incluir_arquivadas: z.boolean().optional() },
      annotations: LEITURA,
    },
    async ({ titulares: ids, incluir_arquivadas }) => {
      const contas = await listContasReais({
        contas: await visaoDe(ids),
        incluirArquivadas: incluir_arquivadas,
      });
      return ok({
        contas: contas.map((c) => ({
          id: c.id,
          nome: c.name,
          tipo: c.kind,
          banco: c.institution,
          saldo: dinheiro(c.saldo),
          ciclo:
            c.kind === "cartao" ? { fechamento: c.cardClosingDay, vencimento: c.cardDueDay } : undefined,
          titulares: c.titulares.map((t) => t.name),
          arquivada: c.archived,
        })),
      });
    },
  );

  server.registerTool(
    "listar_categorias",
    {
      title: "Listar categorias",
      description: "Categorias (grupos e folhas) com os eixos valor/tempo. Só folhas recebem lançamento.",
      annotations: LEITURA,
    },
    async () => {
      const cats = await listAllCategories();
      return ok({
        categorias: cats.map((c) => ({
          id: c.id,
          nome: c.name,
          grupo: c.parentId,
          folha: c.valor != null,
          valor: c.valor,
          tempo: c.tempo,
          arquivada: c.archived,
        })),
      });
    },
  );

  server.registerTool(
    "listar_lancamentos",
    {
      title: "Listar lançamentos",
      description: "Lançamentos mais recentes (com categoria, autor e marcação de estorno).",
      inputSchema: {
        titulares,
        limite: z.number().int().min(1).max(500).default(50),
        desde: dataIso.optional().describe("Só lançamentos a partir desta data (YYYY-MM-DD)."),
      },
      annotations: LEITURA,
    },
    async ({ titulares: ids, limite, desde }) => {
      const lista = await listLancamentosResumo(await visaoDe(ids), desde ? 5000 : limite);
      return ok({
        lancamentos: lista
          .filter((l) => !desde || isoDia(l.occurredOn) >= desde)
          .slice(0, limite)
          .map((l) => ({
            id: l.id,
            data: isoDia(l.occurredOn),
            descricao: l.memo,
            tipo: l.tipo,
            categoria: l.categoria,
            valor: dinheiro(l.valor),
            autor: l.autor,
            estornado: l.isReversed,
            ehEstorno: l.isReversal,
          })),
      });
    },
  );

  server.registerTool(
    "ver_faturas",
    {
      title: "Ver faturas",
      description: "Faturas por cartão: fechamento, vencimento (derivado do ciclo), total e status (aberta/fechada/parcial/paga).",
      inputSchema: { titulares },
      annotations: LEITURA,
    },
    async ({ titulares: ids }) => {
      const cartoes = await faturasPorCartao(await visaoDe(ids));
      return ok({
        cartoes: cartoes.map((c) => ({
          id: c.id,
          nome: c.nome,
          faturas: c.faturas.map((f) => ({
            fechamento: isoDia(f.fechamento),
            vencimento: isoDia(f.vencimento),
            total: dinheiro(f.total),
            status: f.status,
          })),
        })),
      });
    },
  );

  server.registerTool(
    "relatorio_gastos",
    {
      title: "Relatório de gastos",
      description: "Gasto líquido por categoria (com eixos), por mês, por projeto e total de IOF.",
      inputSchema: { titulares },
      annotations: LEITURA,
    },
    async ({ titulares: ids }) => {
      const visao = await visaoDe(ids);
      const [porCategoria, porMes, porProjeto, iof] = await Promise.all([
        gastoPorCategoria(visao),
        gastoPorMes(visao),
        custoPorTag(visao),
        totalIof(visao),
      ]);
      return ok({
        porCategoria: porCategoria.map((c) => ({ ...c, total: dinheiro(c.total) })),
        porMes: porMes.map((m) => ({ mes: m.mes, total: dinheiro(m.total) })),
        porProjeto: porProjeto.map((p) => ({ ...p, total: dinheiro(p.total) })),
        iof: dinheiro(iof),
      });
    },
  );

  server.registerTool(
    "listar_fixos",
    {
      title: "Listar fixos do mês",
      description:
        "Despesas fixas recorrentes com conta, titulares, categoria, dia previsto, observação, início, tipo de valor e se já foram lançadas no mês. Inclui previsto × faturado quando já lançado.",
      inputSchema: { incluir_arquivados: z.boolean().optional() },
      annotations: LEITURA,
    },
    async ({ incluir_arquivados }) => {
      const recs = incluir_arquivados
        ? await listRecurringExpenses({ incluirArquivados: true })
        : await recurringComStatusMes();
      return ok({
        fixos: recs.map((r) => ({
          id: r.id,
          descricao: r.description,
          valor: dinheiro(r.amount),
          tipoValor: r.amountKind,
          categoriaId: r.categoryId,
          categoria: r.categoryName,
          contaId: r.accountId,
          conta: r.accountName,
          tipoConta: r.accountKind,
          titulares: r.titulares.map((t) => t.name),
          diaPrevisto: r.dueDay,
          observacao: r.note,
          inicio: r.startsAt,
          ativo: r.active,
          vigenteNoMes: r.vigenteNoMes,
          lancadoNoMes: r.lancado,
          faturado: r.faturado != null ? dinheiro(r.faturado) : null,
          diferenca: r.diferenca != null ? dinheiro(r.diferenca) : null,
        })),
      });
    },
  );

  server.registerTool(
    "listar_parcelamentos",
    {
      title: "Listar parcelamentos",
      description: "Planos de parcelamento: total, nº de parcelas, quantas já viraram lançamento e o cartão.",
      annotations: LEITURA,
    },
    async () => {
      const planos = await listInstallmentPlans();
      return ok({
        parcelamentos: planos.map((p) => ({
          id: p.id,
          descricao: p.description,
          cartao: p.cardName,
          total: dinheiro(p.total),
          parcelas: p.count,
          realizadas: p.realizadas,
          primeiraCompra: isoDia(p.firstDate),
        })),
      });
    },
  );

  server.registerTool(
    "listar_contrapartes",
    {
      title: "Listar contrapartes",
      description: "Pessoas com saldo de mão dupla (quem me deve / a quem devo).",
      annotations: LEITURA,
    },
    async () => {
      const [todas, saldos] = await Promise.all([listAllCounterparties(), listCounterpartyBalances()]);
      const saldo = new Map(saldos.map((s) => [s.id, s.saldo]));
      return ok({
        contrapartes: todas.map((c) => ({
          id: c.id,
          nome: c.name,
          aReceber: dinheiro(saldo.get(c.id) ?? 0n),
          arquivada: c.archived,
        })),
      });
    },
  );

  server.registerTool(
    "listar_projetos",
    {
      title: "Listar projetos",
      description: "Projetos/tags (dimensão que cruza categorias) e o custo líquido de cada um.",
      annotations: LEITURA,
    },
    async () => {
      const [lista, custos] = await Promise.all([listTags(), custoPorTag()]);
      const custo = new Map(custos.map((c) => [c.id, c.total]));
      return ok({
        projetos: lista.map((t) => ({ id: t.id, nome: t.name, custo: dinheiro(custo.get(t.id) ?? 0n) })),
      });
    },
  );

  server.registerTool(
    "listar_pendentes",
    {
      title: "Listar pendentes de confirmação",
      description: "Fila de confirmação: lançamentos importados/propostos que ainda não contam no saldo.",
      annotations: LEITURA,
    },
    async () => {
      const pend = await listPendingStagingComFixos();
      return ok({
        pendentes: pend.map((p) => ({
          id: p.id,
          fonte: p.source,
          contaId: p.accountId,
          data: isoDia(p.occurredOn),
          descricao: p.description,
          valor: dinheiro(p.amount),
          tipo: p.tipo,
          parcela: p.installmentNumero ? `${p.installmentNumero}/${p.installmentTotal}` : null,
          categoriaSugeridaId: p.suggestedCategoryId,
          coincidenciasFixo: p.coincidenciasFixo.map((c) => ({
            fixoId: c.fixoId,
            descricao: c.descricao,
            previsto: dinheiro(c.previsto),
            tipoValor: c.amountKind,
            lancadoNoMes: c.lancadoNoMes,
            proximidade: c.proximidade,
            sugestao: c.lancadoNoMes ? "possivel_duplicidade" : "vincular",
          })),
        })),
      });
    },
  );

  server.registerTool(
    "saldos_para_conciliar",
    {
      title: "Saldos para conciliar",
      description: "Saldo derivado de cada conta corrente/investimento, para comparar com o saldo real do banco.",
      annotations: LEITURA,
    },
    async () => {
      const saldos = await saldosReais();
      return ok({ contas: saldos.map((s) => ({ ...s, saldo: dinheiro(s.saldo) })) });
    },
  );

  server.registerTool(
    "listar_usuarios",
    {
      title: "Listar usuários",
      description: "Pessoas da casa (ids servem para o recorte por titular).",
      annotations: LEITURA,
    },
    async () => {
      const us = await listUsuarios();
      return ok({
        voce: ator.id,
        usuarios: us.map((u) => ({ id: u.id, nome: u.name, admin: u.role === "admin" })),
      });
    },
  );

  // ── Lançar (vale no saldo) ──────────────────────────────────────────────

  server.registerTool(
    "lancar_despesa",
    {
      title: "Lançar despesa",
      description:
        "Despesa que o usuário pediu para lançar. Suporta rateio/reembolso (contraparte + quanto ela devolve), IOF à parte, parcelamento (cartão) e projetos.",
      inputSchema: {
        valor: reais,
        data: dataIso.optional().describe("Padrão: hoje."),
        conta_id: z.string().describe("Conta corrente ou cartão de onde saiu (listar_contas)."),
        categoria_id: z.string().describe("Categoria-folha (listar_categorias)."),
        descricao: z.string().max(200).optional(),
        contraparte_id: z.string().optional().describe("Quem vai reembolsar parte (listar_contrapartes)."),
        valor_reembolsavel: reais.optional().describe("Quanto a contraparte devolve."),
        iof: reais.optional(),
        parcelas: z.number().int().min(1).max(99).optional(),
        projeto_ids: z.array(z.string()).optional(),
      },
      annotations: ESCRITA,
    },
    (a) =>
      executar(async () =>
        deResultado(
          await operacoes.lancarDespesa(
            {
              valor: positivo(a.valor),
              data: dia(a.data) ?? hoje(),
              contaId: a.conta_id,
              categoriaId: a.categoria_id,
              descricao: a.descricao,
              contraparteId: a.contraparte_id,
              reembolsavel: a.valor_reembolsavel ? positivo(a.valor_reembolsavel, "reembolso") : undefined,
              iof: a.iof ? positivo(a.iof, "IOF") : undefined,
              parcelas: a.parcelas,
              tagIds: a.projeto_ids,
            },
            ator.id,
          ),
          "Despesa lançada.",
        ),
      ),
  );

  server.registerTool(
    "registrar_renda",
    {
      title: "Registrar renda",
      description: "Entrada de dinheiro (salário, pró-labore…) numa conta corrente.",
      inputSchema: {
        conta_id: z.string(),
        valor: reais,
        descricao: z.string().max(200).optional(),
        data: dataIso.optional(),
      },
      annotations: ESCRITA,
    },
    (a) =>
      executar(async () =>
        deResultado(
          await operacoes.registrarRenda(
            { contaId: a.conta_id, valor: positivo(a.valor), descricao: a.descricao, data: dia(a.data) },
            ator.id,
          ),
          "Renda registrada.",
        ),
      ),
  );

  server.registerTool(
    "registrar_aporte",
    {
      title: "Registrar aporte",
      description: "Aporte em investimento: transferência conta → investimento (nunca é despesa).",
      inputSchema: {
        conta_id: z.string(),
        investimento_id: z.string(),
        valor: reais,
        data: dataIso.optional(),
      },
      annotations: ESCRITA,
    },
    (a) =>
      executar(async () =>
        deResultado(
          await operacoes.registrarAporte(
            {
              contaId: a.conta_id,
              investimentoId: a.investimento_id,
              valor: positivo(a.valor),
              data: dia(a.data),
            },
            ator.id,
          ),
          "Aporte registrado.",
        ),
      ),
  );

  server.registerTool(
    "pagar_fatura",
    {
      title: "Pagar fatura",
      description: "Pagamento de fatura: transferência conta corrente → cartão (reduz a dívida).",
      inputSchema: { cartao_id: z.string(), conta_id: z.string(), valor: reais, data: dataIso.optional() },
      annotations: ESCRITA,
    },
    (a) =>
      executar(async () =>
        deResultado(
          await operacoes.pagarFatura(
            { cartaoId: a.cartao_id, contaId: a.conta_id, valor: positivo(a.valor), data: dia(a.data) },
            ator.id,
          ),
          "Pagamento registrado.",
        ),
      ),
  );

  server.registerTool(
    "registrar_reembolso",
    {
      title: "Registrar reembolso recebido",
      description: "Uma contraparte devolveu dinheiro: entra na conta (ou abate o cartão) e reduz o a-receber.",
      inputSchema: {
        contraparte_id: z.string(),
        destino_id: z.string().describe("Conta corrente ou cartão que recebeu."),
        valor: reais,
        data: dataIso.optional(),
      },
      annotations: ESCRITA,
    },
    (a) =>
      executar(async () =>
        deResultado(
          await operacoes.registrarReembolso(
            {
              contraparteId: a.contraparte_id,
              destinoId: a.destino_id,
              valor: positivo(a.valor),
              data: dia(a.data),
            },
            ator.id,
          ),
          "Reembolso registrado.",
        ),
      ),
  );

  server.registerTool(
    "lancar_fixo_do_mes",
    {
      title: "Lançar fixo do mês",
      description:
        "Lança a ocorrência deste mês de um fixo recorrente. Idempotente no mês. Informe valor só se o faturado diferir do previsto.",
      inputSchema: {
        fixo_id: z.string().describe("Id de listar_fixos."),
        valor: reais.optional().describe("Valor real faturado; padrão = previsto do cadastro."),
      },
      annotations: { ...ESCRITA, idempotentHint: true },
    },
    (a) =>
      executar(async () =>
        deResultado(
          await operacoes.lancarFixoDoMes(
            a.fixo_id,
            ator.id,
            a.valor ? positivo(a.valor) : undefined,
          ),
          "Fixo lançado no mês (se ainda não estava).",
        ),
      ),
  );

  server.registerTool(
    "conciliar_conta",
    {
      title: "Conciliar conta",
      description:
        "Informa o saldo REAL que o banco mostra; a divergência vira um ajuste auditável. Use só com o saldo dito pelo usuário ou lido do extrato.",
      inputSchema: { conta_id: z.string(), saldo_real: reais },
      annotations: { ...ESCRITA, idempotentHint: true },
    },
    (a) =>
      executar(async () =>
        deResultado(
          await operacoes.conciliarConta(
            { contaId: a.conta_id, saldoReal: centavos(a.saldo_real, "saldo") },
            ator.id,
          ),
          "Conta conciliada.",
        ),
      ),
  );

  // ── Trazer de fora (fila de confirmação) ────────────────────────────────

  server.registerTool(
    "importar_extrato",
    {
      title: "Importar extrato",
      description:
        "Importa o CONTEÚDO de um arquivo de extrato/fatura (OFX/CSV do Nubank, OFX do Sicredi) para a fila de confirmação. Reimportar não duplica.",
      inputSchema: {
        conteudo: z.string().min(1).describe("Texto do arquivo, como veio no anexo."),
        conta_id: z
          .string()
          .optional()
          .describe("Conta de destino; obrigatória se houver mais de uma conta daquele banco/tipo."),
      },
      annotations: { ...ESCRITA, idempotentHint: true },
    },
    async (a) =>
      deResultado(
        await operacoes.importarExtrato({ conteudo: a.conteudo, contaId: a.conta_id }),
        "Extrato na fila de confirmação.",
      ),
  );

  server.registerTool(
    "propor_lancamento",
    {
      title: "Propor lançamento",
      description:
        "Propõe um lançamento encontrado fora (e-mail de compra, Pix…). Vai para a fila de confirmação; não altera saldo. Idempotente por chave_externa.",
      inputSchema: {
        conta_id: z.string().describe("Conta corrente ou cartão."),
        data: dataIso,
        descricao: z.string().min(1).max(200),
        valor: reais.describe('Com sinal: "-45,90" = saída/compra; "1500,00" = entrada.'),
        chave_externa: z.string().min(1).max(200).describe("Id estável da origem (ex.: id da mensagem de e-mail)."),
        categoria_sugerida_id: z.string().optional(),
        parcela_numero: z.number().int().optional(),
        parcela_total: z.number().int().optional(),
      },
      annotations: { ...ESCRITA, idempotentHint: true },
    },
    (a) =>
      executar(async () =>
        deResultado(
          await operacoes.proporLancamento({
            contaId: a.conta_id,
            data: dataCivil(a.data),
            descricao: a.descricao,
            valor: centavos(a.valor),
            chaveExterna: a.chave_externa,
            categoriaSugeridaId: a.categoria_sugerida_id,
            parcela:
              a.parcela_numero && a.parcela_total
                ? { numero: a.parcela_numero, total: a.parcela_total }
                : undefined,
          }),
          "Proposta na fila de confirmação.",
        ),
      ),
  );

  server.registerTool(
    "sugerir_categoria",
    {
      title: "Sugerir categoria",
      description: "Grava a categoria sugerida para um pendente da fila (o humano decide ao confirmar).",
      inputSchema: { pendente_id: z.string(), categoria_id: z.string() },
      annotations: { ...ESCRITA, idempotentHint: true },
    },
    async ({ pendente_id, categoria_id }) => {
      const cats = await listAllCategories();
      const cat = cats.find((c) => c.id === categoria_id);
      if (!cat || cat.valor == null || cat.archived) return falha("Categoria inválida");
      await setSuggestedCategory(pendente_id, categoria_id);
      return ok({ ok: true });
    },
  );

  server.registerTool(
    "confirmar_pendente",
    {
      title: "Confirmar pendente",
      description:
        "Confirma um item da fila: vira lançamento no saldo. SÓ use quando o usuário confirmar explicitamente (humano no loop).",
      inputSchema: {
        pendente_id: z.string(),
        categoria_id: z.string().optional().describe("Obrigatória para despesas sem sugestão herdável."),
        fixo_id: z
          .string()
          .optional()
          .describe("Vincula a um fixo pendente do mês (listar_fixos / coincidenciasFixo)."),
      },
      annotations: ESCRITA,
    },
    async ({ pendente_id, categoria_id, fixo_id }) => {
      const r = await confirmStaging(pendente_id, categoria_id, ator.id, fixo_id);
      return r.error ? falha(r.error) : ok({ ok: true }, "Confirmado.");
    },
  );

  server.registerTool(
    "descartar_pendente",
    {
      title: "Descartar pendente",
      description: "Descarta um item da fila (duplicado, já lançado, irrelevante).",
      inputSchema: { pendente_id: z.string() },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ pendente_id }) => {
      await discardStaging(pendente_id);
      return ok({ ok: true });
    },
  );

  // ── Corrigir ────────────────────────────────────────────────────────────

  server.registerTool(
    "estornar_lancamento",
    {
      title: "Estornar lançamento",
      description:
        "Reverte um lançamento gravando o estorno (o original fica, append-only). Para corrigir: estorne e lance de novo.",
      inputSchema: { lancamento_id: z.string() },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ lancamento_id }) => {
      const r = await estornarEntry(lancamento_id, undefined, ator.id);
      return r.error ? falha(r.error) : ok({ ok: true }, "Estornado.");
    },
  );

  server.registerTool(
    "baixar_a_receber",
    {
      title: "Baixar a-receber",
      description: "Desiste de cobrar o saldo de uma contraparte: vira despesa (perda). Só com pedido explícito.",
      inputSchema: { contraparte_id: z.string() },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    },
    async ({ contraparte_id }) => {
      const baixado = await baixarAReceberDaContraparte(contraparte_id, ator.id);
      return ok({ ok: true, baixado: dinheiro(baixado) });
    },
  );

  // ── Cadastros ───────────────────────────────────────────────────────────

  server.registerTool(
    "salvar_conta",
    {
      title: "Criar/editar conta",
      description: "Cria (sem id) ou edita (com id) uma conta real. Cartão exige dia de fechamento e vencimento.",
      inputSchema: {
        id: z.string().optional(),
        nome: z.string().trim().min(1).max(80),
        tipo: z.enum(["corrente", "cartao", "investimento"]),
        banco: z.string().trim().max(60).optional(),
        dia_fechamento: z.number().int().min(1).max(31).optional(),
        dia_vencimento: z.number().int().min(1).max(31).optional(),
        titulares: z.array(z.string()).default([]).describe("Ids de usuário; vazio = conta de todos."),
      },
      annotations: ESCRITA,
    },
    async (a) => {
      if (a.tipo === "cartao" && (a.dia_fechamento == null || a.dia_vencimento == null)) {
        return falha("Cartão precisa de dia de fechamento e de vencimento");
      }
      const usuarios = new Set((await listUsuarios()).map((u) => u.id));
      if (a.titulares.some((t) => !usuarios.has(t))) return falha("Titular desconhecido");
      await upsertConta({
        id: a.id,
        name: a.nome,
        kind: a.tipo,
        institution: a.banco || null,
        cardClosingDay: a.tipo === "cartao" ? a.dia_fechamento! : null,
        cardDueDay: a.tipo === "cartao" ? a.dia_vencimento! : null,
        titulares: a.titulares,
      });
      return ok({ ok: true }, "Conta salva.");
    },
  );

  server.registerTool(
    "arquivar_conta",
    {
      title: "Arquivar/restaurar conta",
      description: "Arquiva (some das listas, histórico fica) ou restaura uma conta.",
      inputSchema: { id: z.string(), arquivar: z.boolean().default(true) },
      annotations: { ...ESCRITA, idempotentHint: true },
    },
    async ({ id, arquivar }) => {
      await setContaArchived(id, arquivar);
      return ok({ ok: true });
    },
  );

  server.registerTool(
    "salvar_categoria",
    {
      title: "Criar/editar categoria",
      description: "Grupo (sem eixos) ou folha (com grupo, valor e tempo).",
      inputSchema: {
        id: z.string().optional(),
        nome: z.string().trim().min(1).max(60),
        grupo: z.boolean().default(false).describe("true = categoria-grupo."),
        grupo_id: z.string().optional().describe("Grupo da folha."),
        valor: z.enum(["necessidade", "superfluo"]).optional(),
        tempo: z.enum(["fixo", "variavel"]).optional(),
      },
      annotations: ESCRITA,
    },
    async (a) => {
      if (!a.grupo && (!a.grupo_id || !a.valor || !a.tempo)) {
        return falha("Folha precisa de grupo_id, valor e tempo");
      }
      const r = await upsertCategoria({
        id: a.id,
        name: a.nome,
        group: a.grupo,
        parentId: a.grupo_id ?? null,
        valor: a.valor ?? null,
        tempo: a.tempo ?? null,
      });
      return r.error ? falha(r.error) : ok({ ok: true }, "Categoria salva.");
    },
  );

  server.registerTool(
    "arquivar_categoria",
    {
      title: "Arquivar categoria",
      description: "Arquiva uma categoria (grupos com folhas ativas são recusados).",
      inputSchema: { id: z.string() },
      annotations: { ...ESCRITA, idempotentHint: true },
    },
    async ({ id }) => {
      const r = await archiveCategoria(id);
      return r.error ? falha(r.error) : ok({ ok: true });
    },
  );

  server.registerTool(
    "salvar_contraparte",
    {
      title: "Criar/editar contraparte",
      description: "Pessoa com quem há reembolsos/rateios.",
      inputSchema: { id: z.string().optional(), nome: z.string().trim().min(1).max(80) },
      annotations: ESCRITA,
    },
    async ({ id, nome }) => {
      const r = await upsertContraparte({ id, name: nome });
      return r.error ? falha(r.error) : ok({ ok: true }, "Contraparte salva.");
    },
  );

  server.registerTool(
    "criar_projeto",
    {
      title: "Criar projeto",
      description: "Projeto/tag para marcar lançamentos (ex.: Viagem, Reforma). Idempotente pelo nome.",
      inputSchema: { nome: z.string().trim().min(1).max(60) },
      annotations: { ...ESCRITA, idempotentHint: true },
    },
    async ({ nome }) => deResultado(await operacoes.criarProjeto(nome), "Projeto pronto."),
  );

  server.registerTool(
    "criar_fixo",
    {
      title: "Criar fixo recorrente",
      description: "Despesa que cai todo mês (assinatura, aluguel) — alimenta o piso fixo da previsão.",
      inputSchema: {
        descricao: z.string().trim().min(1).max(120),
        categoria_id: z.string(),
        conta_id: z.string(),
        valor: reais,
        tipo_valor: z.enum(["exato", "estimado"]).optional(),
        dia_previsto: z.number().int().min(1).max(31).optional(),
        observacao: z.string().max(200).optional(),
        inicio: z
          .string()
          .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
          .optional()
          .describe("Mês de início YYYY-MM. Antes disso o fixo não entra na previsão."),
      },
      annotations: ESCRITA,
    },
    (a) =>
      executar(async () =>
        deResultado(
          await operacoes.criarFixo({
            descricao: a.descricao,
            categoriaId: a.categoria_id,
            contaId: a.conta_id,
            valor: positivo(a.valor),
            tipoValor: a.tipo_valor,
            diaPrevisto: a.dia_previsto,
            observacao: a.observacao,
            inicio: a.inicio,
          }),
          "Fixo criado.",
        ),
      ),
  );

  server.registerTool(
    "editar_fixo",
    {
      title: "Editar fixo recorrente",
      description: "Atualiza cadastro de um fixo. Não altera lançamentos já gravados no ledger.",
      inputSchema: {
        id: z.string(),
        descricao: z.string().trim().min(1).max(120),
        categoria_id: z.string(),
        conta_id: z.string(),
        valor: reais,
        tipo_valor: z.enum(["exato", "estimado"]).optional(),
        dia_previsto: z.number().int().min(1).max(31).optional(),
        observacao: z.string().max(200).optional(),
        inicio: z
          .string()
          .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
          .optional(),
      },
      annotations: ESCRITA,
    },
    (a) =>
      executar(async () =>
        deResultado(
          await operacoes.editarFixo(a.id, {
            descricao: a.descricao,
            categoriaId: a.categoria_id,
            contaId: a.conta_id,
            valor: positivo(a.valor),
            tipoValor: a.tipo_valor,
            diaPrevisto: a.dia_previsto,
            observacao: a.observacao,
            inicio: a.inicio,
          }),
          "Fixo atualizado.",
        ),
      ),
  );

  server.registerTool(
    "arquivar_fixo",
    {
      title: "Arquivar/restaurar fixo",
      description: "Arquiva (some da previsão, histórico fica) ou restaura um fixo. Sem deleção física.",
      inputSchema: { id: z.string(), arquivar: z.boolean().default(true) },
      annotations: { ...ESCRITA, idempotentHint: true },
    },
    async ({ id, arquivar }) => {
      const r = await operacoes.arquivarFixo(id, arquivar);
      return "error" in r ? falha(r.error) : ok({ ok: true });
    },
  );

  // ── Pessoas (admin) ─────────────────────────────────────────────────────

  if (ator.role === "admin") {
    server.registerTool(
      "convidar_pessoa",
      {
        title: "Convidar pessoa",
        description:
          "Gera um link de convite de uso único para alguém entrar na casa. Entregue o link ao usuário; ele escolhe quem recebe.",
        inputSchema: {
          email: z.email().optional().describe("Restringe o convite a este e-mail."),
          admin: z.boolean().default(false),
          validade_dias: z.number().int().min(1).max(30).default(7),
        },
        annotations: ESCRITA,
      },
      async (a) => {
        const { token, expiresAt } = await criarConvite({
          email: a.email,
          role: a.admin ? "admin" : "user",
          criadoPor: ator.id,
          validadeDias: a.validade_dias,
        });
        return ok({ link: `${appUrl()}/convite/${token}`, expiraEm: expiresAt.toISOString() }, "Convite criado.");
      },
    );
  }

  // ── Resources ───────────────────────────────────────────────────────────

  server.registerResource(
    "guia",
    "fin://guia",
    { title: "Guia do sistema", description: "Regras do domínio e mapa das ferramentas.", mimeType: "text/markdown" },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/markdown", text: GUIA }] }),
  );

  server.registerResource(
    "categorias",
    "fin://categorias",
    { title: "Categorias", description: "Árvore de categorias com eixos.", mimeType: "application/json" },
    async (uri) => {
      const cats = await listAllCategories();
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(cats, null, 2) }] };
    },
  );

  server.registerResource(
    "contas",
    "fin://contas",
    { title: "Contas", description: "Contas reais com saldo.", mimeType: "application/json" },
    async (uri) => {
      const contas = await listContasReais();
      const text = JSON.stringify(
        contas.map((c) => ({ id: c.id, nome: c.name, tipo: c.kind, banco: c.institution, saldo: dinheiro(c.saldo) })),
        null,
        2,
      );
      return { contents: [{ uri: uri.href, mimeType: "application/json", text }] };
    },
  );

  server.registerResource(
    "lancamento",
    new ResourceTemplate("fin://lancamentos/{id}", { list: undefined }),
    { title: "Lançamento", description: "Um lançamento com todas as partidas.", mimeType: "application/json" },
    async (uri, { id }) => {
      const entries = await listEntries();
      const e = entries.find((x) => x.id === String(id));
      if (!e) throw new Error("Lançamento não encontrado");
      const text = JSON.stringify(
        {
          id: e.id,
          data: isoDia(e.occurredOn),
          descricao: e.memo,
          partidas: e.postings.map((p) => ({ conta: p.accountId, tipo: p.kind, valor: dinheiro(p.amount) })),
        },
        null,
        2,
      );
      return { contents: [{ uri: uri.href, mimeType: "application/json", text }] };
    },
  );

  server.registerResource(
    "fatura",
    new ResourceTemplate("fin://faturas/{cartaoId}", {
      list: undefined,
      complete: { cartaoId: (v) => completarConta(v, ["cartao"]) },
    }),
    { title: "Faturas do cartão", description: "Faturas de um cartão com status.", mimeType: "application/json" },
    async (uri, { cartaoId }) => {
      const c = (await faturasPorCartao()).find((x) => x.id === String(cartaoId));
      const text = JSON.stringify(
        c
          ? c.faturas.map((f) => ({
              vencimento: isoDia(f.vencimento),
              total: dinheiro(f.total),
              status: f.status,
            }))
          : [],
        null,
        2,
      );
      return { contents: [{ uri: uri.href, mimeType: "application/json", text }] };
    },
  );

  // ── Prompts ─────────────────────────────────────────────────────────────

  server.registerPrompt(
    "importar_caixa_de_entrada",
    {
      title: "Importar da caixa de entrada",
      description: "Varre a caixa de e-mail do usuário atrás de extratos e notificações bancárias e traz para a fila.",
      argsSchema: {
        desde: z.string().optional().describe("Desde quando procurar (YYYY-MM-DD). Padrão: últimos 7 dias."),
      },
    },
    ({ desde }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Procure na minha caixa de e-mail${desde ? ` desde ${desde}` : " dos últimos 7 dias"} mensagens dos meus bancos e cartões (faturas, extratos, notificações de compra, Pix).
1. Leia listar_contas para saber quais contas e bancos existem.
2. Anexo OFX/CSV de extrato ou fatura → importar_extrato com o conteúdo do arquivo (informe conta_id se houver mais de uma conta daquele banco).
3. Notificação de compra/Pix no corpo → propor_lancamento com chave_externa = id da mensagem, valor com sinal e uma categoria_sugerida_id (listar_categorias).
4. Não confirme nada. No fim, mostre listar_pendentes resumido e pergunte o que devo confirmar.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "fechar_mes",
    {
      title: "Fechar o mês",
      description: "Revisão do mês: pendências, fixos, faturas, conciliação e onde o dinheiro foi.",
    },
    () => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Faça o fechamento do mês comigo:
1. resumo_financeiro e listar_pendentes — me diga o que falta confirmar.
2. listar_fixos — quais fixos ainda não foram lançados?
3. ver_faturas — alguma fatura fechada a pagar?
4. saldos_para_conciliar — me pergunte o saldo real de cada conta e concilie com conciliar_conta.
5. relatorio_gastos — onde foi o dinheiro do mês, separando necessidade × supérfluo.
Peça minha confirmação antes de qualquer lançamento.`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "lancar_gasto",
    {
      title: "Lançar um gasto",
      description: "Lança um gasto rápido, conferindo conta e categoria.",
      argsSchema: {
        descricao: z.string(),
        valor: z.string().describe('Em reais, ex.: "45,90".'),
        conta: completable(z.string(), (v) => completarConta(v, ["corrente", "cartao"])),
        categoria: completable(z.string(), (v) => completarCategoria(v)),
      },
    },
    ({ descricao, valor, conta, categoria }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Lance a despesa "${descricao}" de ${valor} na conta ${conta}, categoria ${categoria}, data de hoje. Use lancar_despesa e me mostre o livre de verdade depois (resumo_financeiro).`,
          },
        },
      ],
    }),
  );

  return server;
}
