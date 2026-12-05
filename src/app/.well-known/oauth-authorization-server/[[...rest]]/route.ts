/**
 * Metadados do servidor de autorização OAuth (RFC 8414) na raiz — onde os
 * clientes MCP procuram. Também atende o sufixo de caminho
 * (`/.well-known/oauth-authorization-server/api/auth`).
 */
import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider";
import { auth } from "@/lib/auth/auth";

export const GET = oauthProviderAuthServerMetadata(auth, {
  headers: { "Access-Control-Allow-Origin": "*" },
});
