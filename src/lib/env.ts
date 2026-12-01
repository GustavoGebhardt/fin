/**
 * Runtime configuration. Read lazily (never at import time) so `next build`
 * works without secrets; validated once at boot by `src/instrumentation.ts`.
 */

/** Public URL of the app, without a trailing slash. Base for invite links and the MCP endpoint. */
export function appUrl(): string {
  return (process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

/** True when the app is served over HTTPS (enables HSTS and upgrade-insecure-requests). */
export function servedOverHttps(): boolean {
  return appUrl().startsWith("https://");
}

/** Refuses to start a production server with missing or weak configuration. */
export function assertProductionEnv(): void {
  if (process.env.NODE_ENV !== "production") return;
  const problems: string[] = [];

  if (!process.env.DATABASE_URL) problems.push("DATABASE_URL is required");

  if ((process.env.BETTER_AUTH_SECRET ?? "").length < 32) {
    problems.push("BETTER_AUTH_SECRET must have at least 32 characters (openssl rand -base64 32)");
  }

  const url = process.env.BETTER_AUTH_URL;
  if (!url || !URL.canParse(url)) {
    problems.push("BETTER_AUTH_URL must be the public URL of the app (e.g. https://finance.example.com)");
  }

  if (problems.length > 0) {
    throw new Error(`Invalid configuration:\n- ${problems.join("\n- ")}`);
  }
}
