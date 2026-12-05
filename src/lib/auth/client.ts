/**
 * Cliente do Better Auth para Client Components (login/logout no browser).
 */
"use client";
import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { createAuthClient } from "better-auth/react";

// oauthProviderClient adds the page's signed OAuth request (`oauth_query`) to
// sign-in and consent calls, so the provider can resume an agent's
// authorization; the default redirect plugin then follows `{ redirect, url }`.
export const authClient = createAuthClient({ plugins: [oauthProviderClient()] });
export const { signIn, signUp, signOut, useSession } = authClient;
