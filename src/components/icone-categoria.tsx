/**
 * Ícone de um lançamento a partir do nome da categoria (fallback do logo).
 * Palavra-chave → ícone; as categorias são livres, então o casamento é por
 * trechos do nome, e o que não casar fica com um ícone neutro.
 */
import { createElement } from "react";
import {
  ArrowLeftRight,
  BookOpen,
  Car,
  Coffee,
  Dumbbell,
  Film,
  Fuel,
  Gamepad2,
  Gift,
  HandCoins,
  HeartPulse,
  House,
  Landmark,
  type LucideIcon,
  Monitor,
  Plane,
  Receipt,
  Repeat,
  Scissors,
  Server,
  ShoppingBasket,
  Smartphone,
  Tv,
  Utensils,
  Wine,
  Briefcase,
} from "lucide-react";

import { cn } from "@/lib/utils";

const REGRAS: [RegExp, LucideIcon][] = [
  [/mercado|feira|supermerc/i, ShoppingBasket],
  [/restaurante|delivery|alimenta|comida|ifood/i, Utensils],
  [/caf[ée]|lanche|padaria/i, Coffee],
  [/bebida|bar\b|besteira/i, Wine],
  [/combust|posto|gasolina/i, Fuel],
  [/transporte|uber|carro|estacion/i, Car],
  [/viagem|passage|hotel/i, Plane],
  [/jogo|game/i, Gamepad2],
  [/cinema|lazer/i, Film],
  [/streaming|m[íi]dia|tv/i, Tv],
  [/sa[úu]de|m[ée]dico|farm[áa]cia|hospital/i, HeartPulse],
  [/academia|esporte|gin[áa]stica/i, Dumbbell],
  [/barbe|cabelo|sal[ãa]o/i, Scissors],
  [/casa|aluguel|manuten|condom/i, House],
  [/eletr[ôo]nic|gadget/i, Monitor],
  [/app|ia\b|celular/i, Smartphone],
  [/servidor|infra|aws|homelab/i, Server],
  [/estudo|curso|livro|educa/i, BookOpen],
  [/presente/i, Gift],
  [/assinatura|compromisso|fixo/i, Repeat],
  [/imposto|das\b|taxa|tarifa/i, Landmark],
  [/trabalho/i, Briefcase],
];

export type TipoLancamento = "despesa" | "renda" | "movimento";

export function iconeDaCategoria(nome: string | null | undefined): LucideIcon {
  if (nome) for (const [re, icone] of REGRAS) if (re.test(nome)) return icone;
  return Receipt;
}

/** Selo redondo do lançamento: categoria para despesa, mão para renda, setas para movimento. */
export function IconeLancamento({
  tipo,
  categoria,
  className,
}: {
  tipo: TipoLancamento;
  categoria?: string | null;
  className?: string;
}) {
  // Ícone escolhido por dado (não é componente novo a cada render).
  const icone = createElement(
    tipo === "renda" ? HandCoins : tipo === "movimento" ? ArrowLeftRight : iconeDaCategoria(categoria),
    { className: "size-4", strokeWidth: 1.75 },
  );
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full",
        tipo === "renda"
          ? "bg-accent text-accent-foreground"
          : tipo === "despesa"
            ? "bg-secondary text-foreground/75"
            : "bg-muted text-muted-foreground",
        className,
      )}
    >
      {icone}
    </span>
  );
}
