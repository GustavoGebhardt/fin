/**
 * Hash under which OAuth tokens and codes are stored (`storeTokens` in the
 * OAuth provider). The MCP route uses the same function to find an access token
 * by its value, so the two can never drift apart.
 */
import { createHash } from "node:crypto";

export function hashOAuthToken(token: string): string {
  return createHash("sha256").update(token).digest("base64url");
}
