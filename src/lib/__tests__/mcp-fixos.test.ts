/**
 * Tools MCP de fixos: cadastro, edição, arquivo, listagem enriquecida,
 * lançamento com valor faturado e vínculo na confirmação.
 */
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import { db } from "@/db/client";
import { limparMovimentos } from "./limpar";
import { accounts, categories, user } from "@/db/schema";
import { criarServidorMcp } from "@/mcp/servidor";
import { stageTransactions } from "@/server/staging";
import { hoje } from "@/domain/dates";

const F = {
  corrente: "mcp-fx-corrente",
  cat: "mcp-fx-folha",
} as const;

async function conectar() {
  const server = criarServidorMcp({ id: "mcp-fx-user", name: "MCP", role: "user" });
  const client = new Client({ name: "teste", version: "1.0.0" });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(ct), server.connect(st)]);
  return { client, server };
}

async function chamar(client: Client, name: string, args: Record<string, unknown> = {}) {
  const r = await client.callTool({ name, arguments: args });
  const content = Array.isArray(r.content) ? r.content : [];
  const first = content[0];
  const texto = first && typeof first === "object" && "text" in first ? String(first.text) : "";
  const isError = "isError" in r ? Boolean(r.isError) : false;
  return {
    isError,
    texto,
    dados: r.structuredContent as Record<string, unknown> | undefined,
  };
}

beforeAll(async () => {
  await db
    .insert(user)
    .values({ id: "mcp-fx-user", name: "MCP", email: "mcp.fx@test" })
    .onConflictDoNothing();
  await db
    .insert(categories)
    .values({ id: F.cat, name: "Folha MCP", valor: "necessidade", tempo: "fixo" })
    .onConflictDoNothing();
  await db
    .insert(accounts)
    .values({ id: F.corrente, kind: "corrente", name: "Corrente MCP" })
    .onConflictDoNothing();
});

beforeEach(limparMovimentos);

describe("MCP de fixos", () => {
  it("expõe criar, editar, arquivar, listar enriquecido e lançar com faturado", async () => {
    const { client } = await conectar();
    const tools = await client.listTools();
    const nomes = tools.tools.map((t) => t.name);
    expect(nomes).toEqual(expect.arrayContaining(["criar_fixo", "editar_fixo", "arquivar_fixo", "listar_fixos", "lancar_fixo_do_mes"]));

    const criado = await chamar(client, "criar_fixo", {
      descricao: "Luz",
      categoria_id: F.cat,
      conta_id: F.corrente,
      valor: "180,00",
      tipo_valor: "estimado",
      dia_previsto: 15,
      observacao: "varia",
      inicio: "2026-01",
    });
    expect(criado.isError).toBeFalsy();
    const id = String(criado.dados?.id ?? "");
    expect(id).toBeTruthy();

    const editado = await chamar(client, "editar_fixo", {
      id,
      descricao: "Energia",
      categoria_id: F.cat,
      conta_id: F.corrente,
      valor: "190,00",
      tipo_valor: "estimado",
      dia_previsto: 16,
      observacao: "verão",
    });
    expect(editado.isError).toBeFalsy();

    const lista = await chamar(client, "listar_fixos");
    const fixos = (lista.dados?.fixos ?? []) as Array<Record<string, unknown>>;
    const linha = fixos.find((f) => f.id === id);
    expect(linha).toMatchObject({
      descricao: "Energia",
      tipoValor: "estimado",
      categoria: "Folha MCP",
      conta: "Corrente MCP",
      tipoConta: "corrente",
      diaPrevisto: 16,
      observacao: "verão",
      ativo: true,
    });

    const lancado = await chamar(client, "lancar_fixo_do_mes", { fixo_id: id, valor: "214,37" });
    expect(lancado.isError).toBeFalsy();
    expect(lancado.dados).toMatchObject({ ok: true, jaLancado: false });

    const depois = await chamar(client, "listar_fixos");
    const lanc = ((depois.dados?.fixos ?? []) as Array<Record<string, unknown>>).find((f) => f.id === id);
    expect(lanc?.lancadoNoMes).toBe(true);
    expect(lanc?.faturado).toMatchObject({ centavos: 21437 });
    expect(lanc?.diferenca).toMatchObject({ centavos: 2437 });

    const arquivado = await chamar(client, "arquivar_fixo", { id, arquivar: true });
    expect(arquivado.isError).toBeFalsy();
    const ativos = await chamar(client, "listar_fixos");
    expect(((ativos.dados?.fixos ?? []) as Array<{ id: string }>).some((f) => f.id === id)).toBe(false);

    const comArquivados = await chamar(client, "listar_fixos", { incluir_arquivados: true });
    const arq = ((comArquivados.dados?.fixos ?? []) as Array<Record<string, unknown>>).find((f) => f.id === id);
    expect(arq?.ativo).toBe(false);

    await client.close();
  });

  it("listar_pendentes sinaliza coincidência e confirmar_pendente aceita fixo_id", async () => {
    const { client } = await conectar();
    const criado = await chamar(client, "criar_fixo", {
      descricao: "Academia",
      categoria_id: F.cat,
      conta_id: F.corrente,
      valor: "129,90",
    });
    const fixoId = String(criado.dados?.id ?? "");

    const [novo] = await stageTransactions("nubank-conta", F.corrente, [
      {
        dedupeKey: `mcp-fx:${crypto.randomUUID()}`,
        date: hoje(),
        description: "ACADEMIA",
        amount: -12990n,
      },
    ]);

    const pend = await chamar(client, "listar_pendentes");
    const linha = ((pend.dados?.pendentes ?? []) as Array<Record<string, unknown>>).find((p) => p.id === novo.id);
    const coinc = (linha?.coincidenciasFixo ?? []) as Array<Record<string, unknown>>;
    expect(coinc[0]).toMatchObject({ fixoId, lancadoNoMes: false, sugestao: "vincular" });

    const conf = await chamar(client, "confirmar_pendente", {
      pendente_id: novo.id,
      fixo_id: fixoId,
    });
    expect(conf.isError).toBeFalsy();

    const lista = await chamar(client, "listar_fixos");
    const fixo = ((lista.dados?.fixos ?? []) as Array<Record<string, unknown>>).find((f) => f.id === fixoId);
    expect(fixo?.lancadoNoMes).toBe(true);

    await client.close();
  });
});
