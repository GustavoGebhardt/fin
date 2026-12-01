"use client";
/** Trecho copiável (comando, URL, JSON) com botão "Copiar". */
import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { cn } from "@/lib/utils";

export function BotaoCopiar({ texto, rotulo = "Copiar", className }: { texto: string; rotulo?: string; className?: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(texto);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 1800);
      }}
      className={cn(
        "text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:ring-ring/50 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium outline-none transition-colors focus-visible:ring-3",
        className,
      )}
      aria-live="polite"
    >
      {copiado ? <Check className="text-positive size-3.5" /> : <Copy className="size-3.5" />}
      {copiado ? "Copiado" : rotulo}
    </button>
  );
}

/** Bloco de código de uma ou várias linhas, com o botão de copiar no canto. */
export function Trecho({ codigo, linguagem }: { codigo: string; linguagem?: string }) {
  return (
    <div className="bg-foreground/[0.035] ring-foreground/8 group relative overflow-hidden rounded-xl ring-1 dark:bg-white/[0.03]">
      {linguagem && (
        <div className="text-muted-foreground border-foreground/8 flex items-center justify-between border-b py-1 pr-1 pl-3.5 text-[11px] font-medium tracking-wide uppercase">
          {linguagem}
          <BotaoCopiar texto={codigo} />
        </div>
      )}
      <div className="flex items-start gap-2">
        <pre className="money min-w-0 flex-1 px-3.5 py-3 text-[13px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
          <code>{codigo}</code>
        </pre>
        {!linguagem && <BotaoCopiar texto={codigo} className="mt-1.5 mr-1.5" />}
      </div>
    </div>
  );
}
