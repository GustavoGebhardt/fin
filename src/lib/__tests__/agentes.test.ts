/**
 * Connected agents (OAuth clients of the MCP endpoint): bearer token lookup,
 * the "Conectar agente" list, the consent screen data, and disconnecting.
 * Rows are written the way the Better Auth adapter writes them (arrays as JSON
 * text, tokens hashed with `hashOAuthToken`).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { oauthAccessToken, oauthClient, oauthConsent, oauthRefreshToken, user } from "@/db/schema";
import { mcpResource } from "@/lib/auth/mcp-resource";
import { hashOAuthToken } from "@/lib/auth/token-hash";
import {
  clienteOAuth,
  desconectarAgente,
  donoDoTokenMcp,
  listAgentesConectados,
} from "@/server/agentes";

const HORA = 60 * 60 * 1000;
let userId: string;

async function novoCliente(nome: string, extra: Partial<typeof oauthClient.$inferInsert> = {}) {
  const clientId = crypto.randomUUID();
  await db.insert(oauthClient).values({
    id: crypto.randomUUID(),
    clientId,
    name: nome,
    redirectUris: JSON.stringify(["https://claude.ai/api/mcp/auth_callback", "http://127.0.0.1:33418/cb"]),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...extra,
  });
  return clientId;
}

async function conectar(clientId: string, tokenOverrides: Partial<typeof oauthAccessToken.$inferInsert> = {}) {
  const agora = new Date();
  await db.insert(oauthConsent).values({
    id: crypto.randomUUID(),
    clientId,
    userId,
    scopes: JSON.stringify(["openid", "offline_access"]),
    resources: JSON.stringify([mcpResource()]),
    createdAt: agora,
    updatedAt: agora,
  });
  const refreshId = crypto.randomUUID();
  await db.insert(oauthRefreshToken).values({
    id: refreshId,
    token: hashOAuthToken(crypto.randomUUID()),
    clientId,
    userId,
    scopes: JSON.stringify(["openid", "offline_access"]),
    resources: JSON.stringify([mcpResource()]),
    expiresAt: new Date(Date.now() + 30 * 24 * HORA),
    createdAt: agora,
  });
  const token = crypto.randomUUID();
  await db.insert(oauthAccessToken).values({
    id: crypto.randomUUID(),
    token: hashOAuthToken(token),
    clientId,
    userId,
    refreshId,
    scopes: JSON.stringify(["openid", "offline_access"]),
    resources: JSON.stringify([mcpResource()]),
    expiresAt: new Date(Date.now() + HORA),
    createdAt: agora,
    ...tokenOverrides,
  });
  return token;
}

beforeAll(async () => {
  userId = crypto.randomUUID();
  await db.insert(user).values({ id: userId, name: "Dona", email: `dona-${userId}@t.local`, role: "user" });
});

describe("agentes", () => {
  it("a valid MCP token resolves to its user; anything else is refused", async () => {
    const clientId = await novoCliente("Claude");
    const token = await conectar(clientId);
    expect(await donoDoTokenMcp(token)).toBe(userId);
    expect(await donoDoTokenMcp(`${token}x`)).toBeNull();

    const expirado = await conectar(await novoCliente("Velho"), { expiresAt: new Date(Date.now() - 1000) });
    expect(await donoDoTokenMcp(expirado)).toBeNull();

    const revogado = await conectar(await novoCliente("Revogado"), { revoked: new Date() });
    expect(await donoDoTokenMcp(revogado)).toBeNull();

    const outroRecurso = await conectar(await novoCliente("Outro"), {
      resources: JSON.stringify(["https://elsewhere.example/api"]),
    });
    expect(await donoDoTokenMcp(outroRecurso)).toBeNull();

    const desativado = await novoCliente("Desativado", { disabled: true });
    expect(await donoDoTokenMcp(await conectar(desativado))).toBeNull();
  });

  it("consent screen shows the client's name and return hosts", async () => {
    const clientId = await novoCliente("Claude Code");
    expect(await clienteOAuth(clientId)).toEqual({
      nome: "Claude Code",
      destinos: ["claude.ai", "127.0.0.1:33418"],
    });
    expect(await clienteOAuth(await novoCliente("Off", { disabled: true }))).toBeNull();
    expect(await clienteOAuth("nao-existe")).toBeNull();
  });

  it("lists connected agents and disconnecting cuts access at once", async () => {
    const clientId = await novoCliente("Agente da casa");
    const token = await conectar(clientId);

    const lista = await listAgentesConectados(userId);
    const agente = lista.find((a) => a.clientId === clientId);
    expect(agente).toMatchObject({ nome: "Agente da casa", ativo: true });

    await desconectarAgente(userId, clientId);
    expect(await donoDoTokenMcp(token)).toBeNull();
    expect((await listAgentesConectados(userId)).some((a) => a.clientId === clientId)).toBe(false);
    const sobras = await db.select().from(oauthRefreshToken).where(eq(oauthRefreshToken.clientId, clientId));
    expect(sobras).toHaveLength(0);
  });
});
