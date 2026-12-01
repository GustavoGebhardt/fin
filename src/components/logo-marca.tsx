"use client";
/**
 * Logo do estabelecimento com fallback: se o logo.dev não achar a
 * marca (404) ou estiver desligado (sem `src`), mostra o conteúdo de `children`
 * — o avatar de sempre. O servidor monta a URL (src/lib/marca.ts).
 */
import { useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export function LogoMarca({
  src,
  className,
  children,
}: {
  src: string | null;
  className?: string;
  children: ReactNode;
}) {
  const [falhou, setFalhou] = useState(false);
  if (!src || falhou) return <>{children}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- CDN externo, já dimensionado; next/image exigiria remotePatterns + otimização desnecessária.
    <img
      src={src}
      alt=""
      aria-hidden
      loading="lazy"
      decoding="async"
      width={36}
      height={36}
      onError={() => setFalhou(true)}
      className={cn("bg-card ring-foreground/8 size-9 shrink-0 rounded-full object-contain ring-1", className)}
    />
  );
}
