/**
 * Metadados do recurso protegido (RFC 9728): diz ao cliente MCP qual servidor
 * de autorização emite tokens para `/api/mcp`. Também atende o
 * sufixo de caminho (`/.well-known/oauth-protected-resource/api/mcp`).
 */
import { authIssuer, mcpResource } from "@/lib/auth/mcp-resource";

export function GET() {
  return Response.json(
    {
      resource: mcpResource(),
      authorization_servers: [authIssuer()],
      bearer_methods_supported: ["header"],
      scopes_supported: ["openid", "profile", "email", "offline_access"],
    },
    {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=3600",
      },
    },
  );
}
