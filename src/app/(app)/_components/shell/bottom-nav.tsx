"use client";
/**
 * Barra inferior (celular): as telas do dia a dia, o Lançar no centro e
 * "Mais" abrindo todas as telas numa gaveta.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarClock, CreditCard, House, Menu } from "lucide-react";

import { cn } from "@/lib/utils";
import { ativo } from "@/navigation/nav";

import { NavSheet } from "./nav-sheet";

const itens = [
  { href: "/", label: "Início", icon: House },
  { href: "/faturas", label: "Faturas", icon: CreditCard },
  null,
  { href: "/previsao", label: "Mês", icon: CalendarClock },
] as const;

const aba =
  "relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] outline-none before:absolute before:inset-x-4 before:top-0 before:h-0.5 before:rounded-full";

export function BottomNav({ pendentes, isAdmin }: { pendentes: number; isAdmin: boolean }) {
  const path = usePathname();
  return (
    <nav
      aria-label="Navegação principal"
      className="bg-background/92 fixed inset-x-0 bottom-0 z-40 border-t backdrop-blur-md lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 items-center px-1">
        {itens.map((item) => {
          if (!item) {
            return (
              <li key="lancar" className="flex justify-center">
                <Link
                  href="/lancar"
                  className="bg-primary text-primary-foreground focus-visible:ring-ring/40 flex h-10 items-center gap-1.5 rounded-md px-3.5 text-[13px] font-medium outline-none focus-visible:ring-3"
                >
                  <span className="ring-livre" aria-hidden />
                  Lançar
                </Link>
              </li>
            );
          }
          const on = ativo(path, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  aba,
                  on ? "text-foreground font-medium before:bg-foreground" : "text-muted-foreground",
                )}
              >
                <item.icon className="size-5" strokeWidth={on ? 2 : 1.6} />
                {item.label}
              </Link>
            </li>
          );
        })}
        <li>
          <NavSheet
            isAdmin={isAdmin}
            trigger={
              <button type="button" className={cn(aba, "text-muted-foreground w-full")}>
                <Menu className="size-5" strokeWidth={1.6} />
                Mais
                {pendentes > 0 && (
                  <span className="bg-foreground absolute top-3 right-[calc(50%-0.9rem)] size-1.5 rounded-full" />
                )}
              </button>
            }
          />
        </li>
      </ul>
    </nav>
  );
}
