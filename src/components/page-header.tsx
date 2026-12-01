import type { ReactNode } from "react";

/** Cabeçalho padrão das telas — título + descrição, ações à direita (abaixo no mobile). */
export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1.5">
        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.035em] sm:text-4xl">{title}</h1>
        {description && (
          <p className="text-muted-foreground max-w-prose text-[15px] text-pretty">{description}</p>
        )}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
