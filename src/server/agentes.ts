/**
 * Agentes (clientes MCP) que o usuário autorizou via OAuth.
 *
 * Um agente "conectado" é um cliente OAuth com token emitido para o usuário.
 * Desconectar apaga tokens e consentimento desse par: o próximo uso exige
 * novo login, e o registro do cliente (DCR) fica — é inofensivo sem token.
 */
import "server-only";
import { and, desc, eq, max, min } from "drizzle-orm";
import { db } from "@/db/client";
import { oauthAccessToken, oauthApplication, oauthConsent } from "@/db/auth-schema";

export interface AgenteConectado {
  clientId: string;
  nome: string;
  conectadoEm: Date;
  ultimoAcesso: Date;
  /** Refresh token ainda válido = o agente consegue voltar sem novo login. */
  ativo: boolean;
}

export async function listAgentesConectados(userId: string): Promise<AgenteConectado[]> {
  const rows = await db
    .select({
      clientId: oauthAccessToken.clientId,
      nome: oauthApplication.name,
      conectadoEm: min(oauthAccessToken.createdAt),
      ultimoAcesso: max(oauthAccessToken.updatedAt),
      expira: max(oauthAccessToken.refreshTokenExpiresAt),
    })
    .from(oauthAccessToken)
    .innerJoin(oauthApplication, eq(oauthApplication.clientId, oauthAccessToken.clientId))
    .where(eq(oauthAccessToken.userId, userId))
    .groupBy(oauthAccessToken.clientId, oauthApplication.name)
    .orderBy(desc(max(oauthAccessToken.updatedAt)));
  const agora = Date.now();
  return rows.map((r) => ({
    clientId: r.clientId,
    nome: r.nome,
    conectadoEm: new Date(r.conectadoEm ?? 0),
    ultimoAcesso: new Date(r.ultimoAcesso ?? 0),
    ativo: new Date(r.expira ?? 0).getTime() > agora,
  }));
}

export async function desconectarAgente(userId: string, clientId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .delete(oauthAccessToken)
      .where(and(eq(oauthAccessToken.userId, userId), eq(oauthAccessToken.clientId, clientId)));
    await tx
      .delete(oauthConsent)
      .where(and(eq(oauthConsent.userId, userId), eq(oauthConsent.clientId, clientId)));
  });
}

/** A registered OAuth client, as shown on the consent screen. */
export async function clienteOAuth(clientId: string) {
  const [c] = await db
    .select({
      nome: oauthApplication.name,
      redirectUrls: oauthApplication.redirectUrls,
      disabled: oauthApplication.disabled,
    })
    .from(oauthApplication)
    .where(eq(oauthApplication.clientId, clientId));
  if (!c || c.disabled) return null;
  const destinos = [
    ...new Set(
      c.redirectUrls
        .split(",")
        .map((u) => (URL.canParse(u) ? new URL(u).host : null))
        .filter((h): h is string => Boolean(h)),
    ),
  ];
  return { nome: c.nome, destinos };
}
