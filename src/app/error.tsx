"use client";
/**
 * Error boundary global das rotas. Num ledger append-only a mensagem
 * importante é: a transação falhou POR INTEIRO — nada foi gravado pela metade.
 */
import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-8 text-center">
      <AlertTriangle className="text-muted-foreground size-10" />
      <div className="space-y-1">
        <h2 className="text-xl font-semibold">Algo deu errado</h2>
        <p className="text-muted-foreground max-w-md text-sm">
          A operação falhou por inteiro — nada foi gravado pela metade no ledger.
          {error.digest && (
            <span className="mt-1 block font-mono text-xs">ref: {error.digest}</span>
          )}
        </p>
      </div>
      <Button onClick={reset}>Tentar de novo</Button>
    </main>
  );
}
