/**
 * The OAuth provider sends the browser to /login and /autorizar with a signed
 * copy of the authorization request (`sig` over the parameters listed in
 * `ba_param`). These helpers read it on the server.
 */
import "server-only";
import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";

import { auth } from "@/lib/auth/auth";

type SearchParams = Record<string, string | string[] | undefined>;

const SIGNATURE_PARAMS = ["sig", "exp", "ba_iat", "ba_pl", "ba_param"];

function toParams(sp: SearchParams): URLSearchParams {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    for (const value of Array.isArray(v) ? v : v === undefined ? [] : [v]) params.append(k, value);
  }
  return params;
}

/** Only the signed parameters, as the provider expects them back. */
function signedOnly(params: URLSearchParams): URLSearchParams | null {
  const names = new Set(params.getAll("ba_param"));
  if (!params.has("sig") || names.size === 0) return null;
  const signed = new URLSearchParams();
  for (const [k, v] of params) if (k === "sig" || k === "ba_param" || names.has(k)) signed.append(k, v);
  return signed;
}

/** The authorization request, if the page carries a valid, unexpired signature. */
export async function verifiedOAuthQuery(sp: SearchParams): Promise<URLSearchParams | null> {
  const signed = signedOnly(toParams(sp));
  if (!signed) return null;
  const { secret } = await auth.$context;
  return (await verifyOAuthQueryParams(signed.toString(), secret)) ? signed : null;
}

/** Authorize URL that resumes the request for a user who is already signed in. */
export function resumeAuthorizeUrl(signed: URLSearchParams): string {
  const query = new URLSearchParams(signed);
  for (const p of SIGNATURE_PARAMS) query.delete(p);
  return `/api/auth/oauth2/authorize?${query}`;
}
