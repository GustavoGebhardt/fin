/**
 * Identifiers of the MCP endpoint as an OAuth protected resource (RFC 8707 /
 * RFC 9728). Clients send `resource=<mcpResource()>` and find the authorization
 * server through `mcpResourceMetadataUrl()`.
 */
import { appUrl } from "@/lib/env";

export function mcpResource(): string {
  return `${appUrl()}/api/mcp`;
}

/** Issuer of the authorization server (Better Auth's base URL). */
export function authIssuer(): string {
  return `${appUrl()}/api/auth`;
}

export function mcpResourceMetadataUrl(): string {
  return `${appUrl()}/.well-known/oauth-protected-resource/api/mcp`;
}
