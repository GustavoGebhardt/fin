/**
 * Endpoint MCP (Streamable HTTP, sem sessão).
 *
 * Auth: opaque OAuth access token issued by `@better-auth/oauth-provider` for
 * this resource. Without a valid token the route answers 401 with a
 * `WWW-Authenticate` header pointing at the protected-resource metadata (RFC
 * 9728): that is how a connector (Claude.ai, Claude Code…) finds where to sign
 * in. Each request builds a server on behalf of the token's owner.
 */
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";

import { mcpResourceMetadataUrl } from "@/lib/auth/mcp-resource";
import { criarServidorMcp } from "@/mcp/servidor";
import { donoDoTokenMcp } from "@/server/agentes";
import { usuarioComAcesso } from "@/server/visao";

export const dynamic = "force-dynamic";

function naoAutorizado(tokenEnviado: boolean): Response {
  const erro = tokenEnviado ? ', error="invalid_token"' : "";
  return Response.json(
    { jsonrpc: "2.0", error: { code: -32001, message: "Não autorizado" }, id: null },
    {
      status: 401,
      headers: {
        "WWW-Authenticate": `Bearer resource_metadata="${mcpResourceMetadataUrl()}"${erro}`,
        "Access-Control-Expose-Headers": "WWW-Authenticate",
      },
    },
  );
}

async function handler(req: Request): Promise<Response> {
  const header = req.headers.get("authorization") ?? "";
  const token = /^Bearer\s+(\S+)$/i.exec(header)?.[1];
  if (!token) return naoAutorizado(header.length > 0);

  const userId = await donoDoTokenMcp(token);
  if (!userId) return naoAutorizado(true);

  const dono = await usuarioComAcesso(userId);
  if (!dono) {
    return Response.json(
      { jsonrpc: "2.0", error: { code: -32001, message: "Usuário sem acesso" }, id: null },
      { status: 403 },
    );
  }

  const server = criarServidorMcp(dono);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // sem sessão: cada POST é autocontido
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    await server.close();
  }
}

export { handler as GET, handler as POST, handler as DELETE };
