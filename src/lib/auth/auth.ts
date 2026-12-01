/**
 * Instância do Better Auth — self-hosted, sessões no nosso SQLite.
 *
 * - E-mail/senha; auto-cadastro SEMPRE fechado. Entra-se por convite do admin
 *   (`src/server/invites.ts`) ou pelo script `npm run user:create`.
 * - Plugin `admin`: papéis admin/user.
 * - Plugin `mcp`: servidor OAuth 2.1 (registro dinâmico de cliente + PKCE) para
 *   que agentes conectem ao MCP do sistema como conector — Claude.ai, Claude
 *   Code, etc.. O usuário faz login aqui e o token age em nome dele.
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins/admin";
import { mcp } from "better-auth/plugins";
import { MIN_PASSWORD_LENGTH } from "@/db/admin";
import { db } from "@/db/client";
import * as schema from "@/db/schema";
import { appUrl } from "@/lib/env";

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
      "/mcp/register": { window: 3600, max: 20 },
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
    mcp({
      loginPage: "/login",
      // Identificador do recurso protegido (RFC 9728) = URL do endpoint MCP.
      resource: `${appUrl()}/api/mcp`,
      oidcConfig: {
        loginPage: "/login",
        // Every authorization is confirmed by the user on this screen; the
        // route handler forces `prompt=consent` (see api/auth/[...all]).
        consentPage: "/autorizar",
        // Conectores (Claude.ai etc.) se registram sozinhos (RFC 7591).
        allowDynamicClientRegistration: true,
        requirePKCE: true,
        // Token de acesso curto; o conector renova com o refresh token.
        accessTokenExpiresIn: 60 * 60,
        scopes: ["openid", "profile", "email", "offline_access"],
      },
    }),
    // Propaga Set-Cookie em Server Actions. DEVE ser o último plugin.
    nextCookies(),
  ],
});
