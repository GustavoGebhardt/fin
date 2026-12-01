import { siglaDaInstituicao } from "@/lib/instituicoes";
import { cn, getInitials } from "@/lib/utils";

/** Selo da conta: quadrado neutro com a sigla da instituição. */
export function ContaSelo({
  institution,
  name,
  className,
}: {
  institution: string | null;
  name: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "bg-muted text-foreground flex size-9 shrink-0 items-center justify-center rounded-md border text-[10.5px] font-semibold tracking-tight",
        className,
      )}
    >
      {siglaDaInstituicao(institution, name)}
    </span>
  );
}

/** Avatares empilhados dos titulares. Sem titular = "todos". */
export function Titulares({
  titulares,
  className,
}: {
  titulares: ReadonlyArray<{ id: string; name: string }>;
  className?: string;
}) {
  if (titulares.length === 0) {
    return <span className={cn("text-muted-foreground text-xs", className)}>de todos</span>;
  }
  return (
    <span
      className={cn("flex -space-x-1", className)}
      title={titulares.map((t) => t.name).join(", ")}
    >
      {titulares.map((t) => (
        <span
          key={t.id}
          className="bg-muted text-foreground ring-card flex size-6 items-center justify-center rounded-full text-[9px] font-semibold ring-2"
        >
          {getInitials(t.name)}
        </span>
      ))}
    </span>
  );
}
