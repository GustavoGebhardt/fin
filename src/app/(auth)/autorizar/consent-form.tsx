"use client";
/**
 * Accept/deny buttons for the OAuth consent screen. Better Auth answers with
 * the client's redirect URI (with a code, or with `error=access_denied`); the
 * browser then leaves the app for the agent.
 */
import { useState } from "react";

import { Button } from "@/components/ui/button";

export function ConsentForm({ code }: { code: string }) {
  const [pending, setPending] = useState<"accept" | "deny" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(accept: boolean) {
    setPending(accept ? "accept" : "deny");
    setError(null);
    try {
      const res = await fetch("/api/auth/oauth2/consent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ accept, consent_code: code }),
      });
      const data = (await res.json().catch(() => null)) as { redirectURI?: string } | null;
      if (!res.ok || !data?.redirectURI) throw new Error();
      window.location.assign(data.redirectURI);
    } catch {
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
