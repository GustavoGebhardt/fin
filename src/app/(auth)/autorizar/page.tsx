/**
 * OAuth consent for MCP agents. Better Auth sends the browser here after
 * sign-in with a one-time `consent_code`; nothing is granted until the user
 * accepts. Shows who is asking and where the browser will be sent back to,
 * which is what tells a real connector apart from a phishing client.
 */
import { redirect } from "next/navigation";
import { Bot } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getOptionalSession } from "@/lib/dal";
import { clienteOAuth } from "@/server/agentes";

import { ConsentForm } from "./consent-form";

export const metadata = { title: "Autorizar agente" };

const PODE = [
  "Ver saldos, faturas, lançamentos e relatórios da casa",
  "Lançar despesas, rendas, pagamentos e aportes em seu nome",
  "Confirmar ou descartar itens da fila de confirmação",
];

export default async function AutorizarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getOptionalSession();
  if (!session) redirect("/login");

  const sp = await searchParams;
  const code = typeof sp.consent_code === "string" ? sp.consent_code : null;
  const clientId = typeof sp.client_id === "string" ? sp.client_id : null;
  const cliente = code && clientId ? await clienteOAuth(clientId) : null;

  return (
    <main className="flex min-h-dvh w-full items-center justify-center p-6">
      <div className="flex w-full max-w-md flex-col gap-6">
        <Card>
          <CardHeader className="gap-3">
            <span className="bg-muted flex size-10 items-center justify-center rounded-lg border">
              <Bot className="size-5" aria-hidden />
            </span>
            <CardTitle className="text-xl">
              {cliente ? `Permitir que ${cliente.nome} acesse suas finanças?` : "Pedido inválido"}
            </CardTitle>
            <CardDescription>
              {cliente
                ? `Você está conectado como ${session.user.email}.`
                : "Este pedido de autorização expirou ou está incompleto. Comece a conexão de novo pelo agente."}
            </CardDescription>
          </CardHeader>
          {cliente && code && (
            <CardContent className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <p className="label">O agente poderá</p>
                <ul className="flex flex-col gap-1.5 text-sm">
                  {PODE.map((p) => (
                    <li key={p} className="flex gap-2">
                      <span aria-hidden className="text-muted-foreground">
                        –
                      </span>
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
              {cliente.destinos.length > 0 && (
                <div className="flex flex-col gap-1">
                  <p className="label">Você voltará para</p>
                  <p className="font-mono text-sm break-all">{cliente.destinos.join(", ")}</p>
                  <p className="text-muted-foreground text-xs">
                    Só permita se você mesmo começou esta conexão nesse endereço.
                  </p>
                </div>
              )}
              <ConsentForm code={code} />
              <p className="text-muted-foreground text-xs">
                Você pode desconectar o agente a qualquer momento em Conectar agente.
              </p>
            </CardContent>
          )}
        </Card>
      </div>
    </main>
  );
}
