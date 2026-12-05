"use client";
/**
 * Accept/deny buttons for the OAuth consent screen. The auth client sends the
 * page's signed request along; the provider answers with the client's redirect
 * URI (with a code, or with `error=access_denied`) and the client follows it,
 * leaving the app for the agent.
 */
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";

export function ConsentForm() {
  const [pending, setPending] = useState<"accept" | "deny" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(accept: boolean) {
    setPending(accept ? "accept" : "deny");
    setError(null);
    const { data, error } = await authClient.$fetch<{ url?: string }>("/oauth2/consent", {
      method: "POST",
      body: { accept },
    });
    if (error || !data?.url) {
      setPending(null);
      setError("Não foi possível concluir. O pedido pode ter expirado — comece de novo pelo agente.");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" disabled={pending !== null} onClick={() => decide(false)}>
          {pending === "deny" ? "Recusando…" : "Recusar"}
        </Button>
        <Button disabled={pending !== null} onClick={() => decide(true)}>
          {pending === "accept" ? "Autorizando…" : "Permitir"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
