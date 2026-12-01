"use client";
/** Formulário de login (Better Auth). */
import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signIn } from "@/lib/auth/client";

export function LoginForm({ continuar }: { continuar: string | null }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    // No fluxo OAuth (conector MCP) o servidor responde ao login com um
    // redirect para o conector, em outra origem: o fetch NÃO pode segui-lo.
    // Com redirect "manual" a resposta vem opaca (status 0), mas o cookie de
    // sessão já foi gravado — então seguimos nós mesmos para o authorize.
    const { error } = await signIn.email(
      { email, password },
      continuar ? { redirect: "manual" } : undefined,
    );
    if (error && !(continuar && error.status === 0)) {
      setPending(false);
      setError(error.message ?? "Falha ao entrar");
      return;
    }
    if (continuar) {
      window.location.assign(continuar);
      return;
    }
    setPending(false);
    router.push("/");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">E-mail</Label>
        <Input
          id="email"
          type="email"
          placeholder="voce@exemplo.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Senha</Label>
        <Input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>
      {error && <p className="text-destructive text-sm">{error}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? "Entrando…" : "Entrar"}
      </Button>
    </form>
  );
}
