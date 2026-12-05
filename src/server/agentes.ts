/**
 * Agentes (clientes MCP) que o usuário autorizou via OAuth.
 *
 * An agent is "connected" once the user accepted its consent. Disconnecting
 * deletes that pair's tokens and consent: the next use needs a new sign-in and
 * consent. The client registration (DCR) stays; it is harmless without tokens.
 */
import "server-only";
import { and, eq, gt, isNull, max } from "drizzle-orm";
import { db } from "@/db/client";
import {
  oauthAccessToken,
  oauthClient,
  oauthConsent,
  oauthRefreshToken,
  session,
} from "@/db/auth-schema";
import { mcpResource } from "@/lib/auth/mcp-resource";
import { hashOAuthToken } from "@/lib/auth/token-hash";

/** Array column written by the Better Auth adapter (JSON text in SQLite). */
function jsonArray(value: string | null): unknown[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export interface AgenteConectado {
  clientId: string;
  nome: string;
  conectadoEm: Date;
  ultimoAcesso: Date;
  /** Refresh token ainda válido = o agente consegue voltar sem novo login. */
  ativo: boolean;
}

export async function listAgentesConectados(userId: string): Promise<AgenteConectado[]> {
  const consents = await db
    .select({
      clientId: oauthConsent.clientId,
      nome: oauthClient.name,
      conectadoEm: oauthConsent.createdAt,
      autorizadoEm: oauthConsent.updatedAt,
    })
    .from(oauthConsent)
    .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
    .where(eq(oauthConsent.userId, userId));
  if (consents.length === 0) return [];

  const agora = new Date();
  const acessos = await db
    .select({ clientId: oauthAccessToken.clientId, ultimo: max(oauthAccessToken.createdAt) })
    .from(oauthAccessToken)
    .where(eq(oauthAccessToken.userId, userId))
    .groupBy(oauthAccessToken.clientId);
  const vivos = await db
    .selectDistinct({ clientId: oauthRefreshToken.clientId })
    .from(oauthRefreshToken)
    .where(
      and(
        eq(oauthRefreshToken.userId, userId),
        isNull(oauthRefreshToken.revoked),
        gt(oauthRefreshToken.expiresAt, agora),
      ),
    );
  const ultimoPorCliente = new Map(acessos.map((a) => [a.clientId, a.ultimo]));
  const ativos = new Set(vivos.map((v) => v.clientId));

  return consents
    .map((c) => ({
      clientId: c.clientId,
      nome: c.nome ?? c.clientId,
      conectadoEm: c.conectadoEm,
      ultimoAcesso: new Date(ultimoPorCliente.get(c.clientId) ?? c.autorizadoEm),
      ativo: ativos.has(c.clientId),
    }))
    .sort((a, b) => b.ultimoAcesso.getTime() - a.ultimoAcesso.getTime());
}

export async function desconectarAgente(userId: string, clientId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .delete(oauthAccessToken)
      .where(and(eq(oauthAccessToken.userId, userId), eq(oauthAccessToken.clientId, clientId)));
    await tx
      .delete(oauthRefreshToken)
      .where(and(eq(oauthRefreshToken.userId, userId), eq(oauthRefreshToken.clientId, clientId)));
    await tx
      .delete(oauthConsent)
      .where(and(eq(oauthConsent.userId, userId), eq(oauthConsent.clientId, clientId)));
  });
}

/** A registered OAuth client, as shown on the consent screen. */
export async function clienteOAuth(clientId: string) {
  const [c] = await db
    .select({
      nome: oauthClient.name,
      redirectUris: oauthClient.redirectUris,
      disabled: oauthClient.disabled,
    })
    .from(oauthClient)
    .where(eq(oauthClient.clientId, clientId));
  if (!c || c.disabled) return null;
  const destinos = [
    ...new Set(
      jsonArray(c.redirectUris)
        .map((u) => (typeof u === "string" && URL.canParse(u) ? new URL(u).host : null))
        .filter((h): h is string => Boolean(h)),
    ),
  ];
  return { nome: c.nome ?? "Agente sem nome", destinos };
}

/**
 * User behind an MCP bearer token, or null when the token is unknown, expired,
 * revoked, issued for another resource, or its client was disabled. Mirrors the
 * provider's own opaque-token validation (including the bound session, when the
 * token has one).
 */
export async function donoDoTokenMcp(token: string): Promise<string | null> {
  const agora = new Date();
  const [t] = await db
    .select({
      userId: oauthAccessToken.userId,
      expiresAt: oauthAccessToken.expiresAt,
      revoked: oauthAccessToken.revoked,
      resources: oauthAccessToken.resources,
      sessionId: oauthAccessToken.sessionId,
      clientDisabled: oauthClient.disabled,
    })
    .from(oauthAccessToken)
    .innerJoin(oauthClient, eq(oauthClient.clientId, oauthAccessToken.clientId))
    .where(eq(oauthAccessToken.token, hashOAuthToken(token)));
  if (!t?.userId || t.revoked || t.clientDisabled || t.expiresAt <= agora) return null;

  if (!jsonArray(t.resources).includes(mcpResource())) return null;

  if (t.sessionId) {
    const [s] = await db
      .select({ id: session.id })
      .from(session)
      .where(and(eq(session.id, t.sessionId), gt(session.expiresAt, agora)));
    if (!s) return null;
  }
  return t.userId;
}
