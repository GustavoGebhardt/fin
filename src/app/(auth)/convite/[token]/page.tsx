/**
 * Página pública do convite. Mostra o formulário só se o token
 * ainda vale; não revela nada sobre convites inválidos além de "inválido".
 */
import Link from "next/link";
import { Wallet } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { conviteValido } from "@/server/invites";

import { AceiteForm } from "./aceite-form";

export const dynamic = "force-dynamic";

export default async function ConvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const convite = await conviteValido(token);

  return (
    <main className="bg-muted/40 flex min-h-screen w-full items-center justify-center p-6">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex items-center justify-center gap-2 font-semibold">
          <Wallet className="size-5" />
          Financeiro
        </div>
        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-xl">
              {convite ? "Você foi convidado" : "Convite inválido"}
            </CardTitle>
            <CardDescription>
              {convite
                ? "Crie seu acesso para ver e lançar as finanças da casa."
                : "Este link expirou, foi revogado ou já foi usado. Peça um novo a quem te convidou."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {convite ? (
              <AceiteForm token={token} email={convite.email} />
            ) : (
              <Link href="/login" className="text-primary block text-center text-sm underline">
                Ir para o login
              </Link>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
