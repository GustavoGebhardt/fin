/**
 * Better Auth endpoints (sessions, admin, OAuth 2.1 for MCP agents).
 *
 * Every MCP authorization must pass through the consent screen. Client
 * registration is open (connectors register themselves), and without consent
 * Better Auth would hand an authorization code to any registered client as soon
 * as a signed-in user opened a crafted authorize link. The plugin only shows the
 * consent page when `prompt` is exactly "consent", so it is forced here.
 */
import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/lib/auth/auth";

const handler = toNextJsHandler(auth);

function withForcedConsent(req: Request): Request {
  const url = new URL(req.url);
  if (!url.pathname.endsWith("/mcp/authorize")) return req;
  if (url.searchParams.get("prompt") === "consent") return req;
  url.searchParams.set("prompt", "consent");
  return new Request(url, req);
}

export const GET = (req: Request) => handler.GET(withForcedConsent(req));
export const POST = handler.POST;
