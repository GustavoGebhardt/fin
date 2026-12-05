/**
 * Better Auth endpoints (sessions, admin, OAuth 2.1 for MCP agents).
 *
 * Every MCP authorization must pass through the consent screen. Client
 * registration is open (connectors register themselves), and the provider skips
 * the screen when an earlier consent covers the request. The owner wants every
 * authorization confirmed, so `prompt=consent` is forced here.
 */
import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/lib/auth/auth";

const handler = toNextJsHandler(auth);

function withForcedConsent(req: Request): Request {
  const url = new URL(req.url);
  if (!url.pathname.endsWith("/oauth2/authorize")) return req;
  // `prompt` is a space-separated list; keep other values (e.g. login).
  const prompts = new Set((url.searchParams.get("prompt") ?? "").split(" ").filter(Boolean));
  if (prompts.has("consent")) return req;
  prompts.delete("none");
  prompts.add("consent");
  url.searchParams.set("prompt", [...prompts].join(" "));
  return new Request(url, req);
}

export const GET = (req: Request) => handler.GET(withForcedConsent(req));
export const POST = handler.POST;
