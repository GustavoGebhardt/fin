/**
 * Metadados do servidor de autorização OAuth (RFC 8414) na raiz — onde os
 * clientes MCP procuram. Também atende o sufixo de caminho
 * (`/.well-known/oauth-authorization-server/api/auth`).
 */
import { oAuthDiscoveryMetadata } from "better-auth/plugins";
import { auth } from "@/lib/auth/auth";

export const GET = oAuthDiscoveryMetadata(auth);
