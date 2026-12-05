/**
 * Instância do Better Auth — self-hosted, sessões no nosso SQLite.
 *
 * - E-mail/senha; auto-cadastro SEMPRE fechado. Entra-se por convite do admin
 *   (`src/server/invites.ts`) ou pelo script `npm run user:create`.
 * - Plugin `admin`: papéis admin/user.
 * - `@better-auth/oauth-provider`: OAuth 2.1 server (dynamic client
 *   registration + PKCE) so agents connect to the MCP endpoint as connectors
 *   (Claude.ai, Claude Code…). The user signs in here and the token acts on
 *   their behalf.
 */
import { oauthProvider } from "@better-auth/oauth-provider";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins/admin";
import { MIN_PASSWORD_LENGTH } from "@/db/admin";
import { db } from "@/db/client";
import * as schema from "@/db/schema";
import { mcpResource } from "@/lib/auth/mcp-resource";
import { hashOAuthToken } from "@/lib/auth/token-hash";

export const MIN_SENHA = MIN_PASSWORD_LENGTH;

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "sqlite", schema }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: MIN_SENHA,
  },
  // Per-IP limits (in-memory: one instance). Login and client registration are
  // the endpoints worth attacking, so they get much tighter budgets.
  rateLimit: {
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/oauth2/register": { window: 3600, max: 20 },
    },
  },
  // Client IP for rate limiting. nginx overwrites X-Forwarded-For with the real
  // client; for direct calls (other containers, no proxy) Next.js fills it with
  // the connection's address. X-Real-IP is ignored: it adds nothing and is just
  // as easy to forge from inside the Docker network.
  advanced: {
    ipAddress: { ipAddressHeaders: ["x-forwarded-for"] },
  },
  plugins: [
    admin({ defaultRole: "user" }),
    oauthProvider({
      loginPage: "/login",
      // Every authorization is confirmed by the user on this screen; the route
      // handler forces `prompt=consent` (see api/auth/[...all]).
      consentPage: "/autorizar",
      // Connectors register themselves (RFC 7591) without credentials.
      allowDynamicClientRegistration: true,
      allowUnauthenticatedClientRegistration: true,
      // A client without `application_type` is native when its redirect is
      // loopback http (Claude Code) and web otherwise (Claude.ai, https only).
      clientRegistrationDefaultApplicationType: "infer",
      // The MCP endpoint is the only protected resource; every client may ask
      // for it.
      resources: [{ identifier: mcpResource(), name: "Fin MCP" }],
      clientRegistrationDefaultResources: [mcpResource()],
      // Opaque access tokens, checked against the database by the MCP route:
      // disconnecting an agent takes effect at once (no JWT outliving it).
      disableJwtPlugin: true,
      // Our own hash, so the MCP route can look tokens up (server/agentes.ts).
      storeTokens: { hash: hashOAuthToken },
      // Short access token; the connector renews it with the refresh token.
      accessTokenExpiresIn: 60 * 60,
      scopes: ["openid", "profile", "email", "offline_access"],
    }),
    // Propaga Set-Cookie em Server Actions. DEVE ser o último plugin.
    nextCookies(),
  ],
});
