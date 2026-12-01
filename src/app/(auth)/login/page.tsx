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
import { getOptionalSession } from "@/lib/dal";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

/**
 * Conector MCP pedindo acesso (OAuth): o servidor de autorização
 * manda para cá com os parâmetros do pedido; depois do login, o fluxo volta
 * para o authorize, que emite o código e devolve ao conector.
 */
function continuacaoOAuth(sp: Record<string, string | string[] | undefined>): string | null {
  if (typeof sp.client_id !== "string") return null;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string") qs.set(k, v);
  return `/api/auth/mcp/authorize?${qs}`;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const continuar = continuacaoOAuth(await searchParams);
  const session = await getOptionalSession();
  if (session) redirect(continuar ?? "/");

  return (
    <main className="bg-muted/40 flex min-h-screen w-full items-center justify-center p-6">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex items-center justify-center gap-2 font-semibold">
          <Wallet className="size-5" />
          Financeiro
        </div>
        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-xl">Entrar</CardTitle>
            <CardDescription>
              {continuar
                ? "Um agente pediu acesso às suas finanças. Entre para autorizar."
                : "Rastreia a realidade e prevê o caixa."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm continuar={continuar} />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
