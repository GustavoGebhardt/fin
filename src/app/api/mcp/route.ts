/**
 * Endpoint MCP (Streamable HTTP, sem sessão).
 *
 * Autenticação: OAuth 2.1 do Better Auth (plugin `mcp`). Sem token válido, o
 * `withMcpAuth` responde 401 com `WWW-Authenticate` apontando para os metadados
 * — é assim que o conector (Claude.ai, Claude Code…) descobre onde fazer login.
 * Cada requisição monta um servidor em nome do dono do token.
 */
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { withMcpAuth } from "better-auth/plugins";

import { auth } from "@/lib/auth/auth";
import { criarServidorMcp } from "@/mcp/servidor";
import { usuarioComAcesso } from "@/server/visao";

export const dynamic = "force-dynamic";

const handler = withMcpAuth(auth, async (req, token) => {
  const dono = token.userId ? await usuarioComAcesso(token.userId) : null;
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
});

export { handler as GET, handler as POST, handler as DELETE };
