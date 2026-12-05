/**
 * Login. Server Component: faz a checagem REAL de sessão
 * (não otimista) e manda para o dashboard se já estiver logado. Assim o "já
 * logado → /" não depende do proxy (que só vê o cookie) e não cria loop.
 */
import { redirect } from "next/navigation";
import { Wallet } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { resumeAuthorizeUrl, verifiedOAuthQuery } from "@/lib/auth/oauth-query";
import { getOptionalSession } from "@/lib/dal";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

/**
 * An MCP connector asking for access: the OAuth provider sends the browser here
 * with a signed copy of the request. The sign-in call carries it back (client
 * plugin) and the provider resumes the authorization: consent, then the code.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const oauth = await verifiedOAuthQuery(await searchParams);
  const session = await getOptionalSession();
  if (session) redirect(oauth ? resumeAuthorizeUrl(oauth) : "/");

  return (
    <main className="bg-muted/40 flex min-h-screen w-full items-center justify-center p-6">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex items-center justify-center gap-2 font-semibold">
          <Wallet className="size-5" />
          Fin
        </div>
        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-xl">Entrar</CardTitle>
            <CardDescription>
              {oauth
                ? "Um agente pediu acesso às suas finanças. Entre para autorizar."
                : "Rastreia a realidade e prevê o caixa."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm oauth={oauth !== null} />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
