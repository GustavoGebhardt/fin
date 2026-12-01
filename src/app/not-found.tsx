import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-8 text-center">
      <p className="text-muted-foreground font-mono text-sm">404</p>
      <h2 className="text-xl font-semibold">Página não encontrada</h2>
      <p className="text-muted-foreground max-w-md text-sm">
        O que você procura não existe ou não é mais editável.
      </p>
      <Button asChild>
        <Link href="/">Voltar ao dashboard</Link>
      </Button>
    </main>
  );
}
