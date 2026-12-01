import { formatBRL, type Cents } from "@/domain/money";
import { cn } from "@/lib/utils";

/**
 * Valor monetário em algarismos tabulares. No número-herói os centavos ficam
 * em cinza: o olho lê a ordem de grandeza primeiro.
 */
export function Money({
  value,
  className,
  sinal = false,
  display = false,
}: {
  value: Cents;
  className?: string;
  /** Mostra "+" em positivos (entradas). */
  sinal?: boolean;
  /** Número-herói (peso e espaçamento de display). */
  display?: boolean;
}) {
  const texto = formatBRL(value);
  const corte = texto.lastIndexOf(",");
  const inteiro = corte >= 0 ? texto.slice(0, corte) : texto;
  const centavos = corte >= 0 ? texto.slice(corte) : "";
  return (
    <span className={cn(display ? "money-display" : "money", "whitespace-nowrap", className)}>
      {sinal && value > 0n ? "+" : ""}
      {inteiro}
      {display ? <span className="text-muted-foreground">{centavos}</span> : centavos}
    </span>
  );
}
