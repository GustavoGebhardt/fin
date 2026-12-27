# Agents (MCP)

The app exposes a [Model Context Protocol](https://modelcontextprotocol.io) server so AI agents can
read and operate the household finances on behalf of a user.

- **Endpoint:** `<BETTER_AUTH_URL>/api/mcp` (Streamable HTTP, stateless)
- **Auth:** OAuth 2.1 (`@better-auth/oauth-provider`) with dynamic client registration, PKCE (S256),
  resource indicators (RFC 8707) and an explicit consent screen
- In the app, **Conectar agente** (`/agentes`) shows the endpoint, step-by-step setup per client and
  the agents you have authorized, with a button to disconnect them.

## Connecting

**Claude (web, desktop, mobile).** In Settings → Connectors, add a custom connector with the endpoint
URL. Requires a public HTTPS address.

**Claude Code**

```bash
claude mcp add --transport http fin https://finance.example.com/api/mcp
```

Then run `/mcp` and choose *Authenticate*.

**Other clients** that support remote MCP servers with OAuth:

```json
{
  "mcpServers": {
    "fin": { "type": "http", "url": "https://finance.example.com/api/mcp" }
  }
}
```

## Authorization flow

1. The client calls the endpoint, receives `401` with `WWW-Authenticate`, and discovers the
   authorization server via `/.well-known/oauth-protected-resource` and
   `/.well-known/oauth-authorization-server` (issuer `<BETTER_AUTH_URL>/api/auth`).
2. It registers itself (RFC 7591, `/api/auth/oauth2/register`) and opens the authorize URL. A client
   with a loopback `http` redirect (Claude Code) is registered as native; any other redirect must be
   `https`.
3. The app's login page receives a signed copy of the request. After signing in, the user sees the
   consent screen (`/autorizar`) with the client's name and the address it will return to. Nothing is
   granted until they choose **Permitir**.
4. The client receives a one-hour opaque access token for `<BETTER_AUTH_URL>/api/mcp` and a refresh
   token. The agent acts as that user, with the same permissions; admin-only tools are only offered
   to admins.

Consent is required on every authorization, including for clients authorized before:
`src/app/api/auth/[...all]/route.ts` adds `prompt=consent` to every authorize request. Disconnecting
an agent deletes its tokens and consent for that user, and the MCP endpoint refuses its token at once.

## Capabilities

**Read:** `resumo_financeiro`, `listar_contas`, `listar_categorias`, `listar_lancamentos`,
`ver_faturas`, `relatorio_gastos`, `listar_fixos`, `listar_parcelamentos`, `listar_contrapartes`,
`listar_projetos`, `listar_pendentes`, `saldos_para_conciliar`, `listar_usuarios`.

**Write:** `lancar_despesa`, `registrar_renda`, `registrar_aporte`, `pagar_fatura`,
`registrar_reembolso`, `lancar_fixo_do_mes`, `conciliar_conta`, `estornar_lancamento`,
`baixar_a_receber`, `criar_fixo`, `editar_fixo`, `arquivar_fixo`, `criar_projeto`, `salvar_conta`, `arquivar_conta`,
`salvar_categoria`, `arquivar_categoria`, `salvar_contraparte`.

**Confirmation queue:** `importar_extrato`, `propor_lancamento`, `sugerir_categoria`,
`confirmar_pendente`, `descartar_pendente`. Imported and proposed items only affect balances after
confirmation.

**Admin only:** `convidar_pessoa`.

**Resources:** `guia` (domain rules and tool map), `categorias`, `contas`, `lancamento`, `fatura`.

**Prompts:** `importar_caixa_de_entrada` (bring statements and notifications from the user's inbox into
the queue), `fechar_mes` (month-end review), `lancar_gasto` (log an expense from a short description).
