/**
 * Metadados do recurso protegido (RFC 9728): diz ao cliente MCP qual servidor
 * de autorização emite tokens para `/api/mcp`. Também atende o
 * sufixo de caminho (`/.well-known/oauth-protected-resource/api/mcp`).
 */
import { oAuthProtectedResourceMetadata } from "better-auth/plugins";
import { auth } from "@/lib/auth/auth";

export const GET = oAuthProtectedResourceMetadata(auth);
