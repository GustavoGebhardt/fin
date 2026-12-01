"use client";
/**
 * Barra superior: marca, as telas da semana, "Mais" agrupado e, à direita,
 * visão, fila de confirmação, tema, conta e o Lançar (a única ação escura).
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ChevronDown, Inbox } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ativo, navGrupos, navPrincipal } from "@/navigation/nav";

import { ThemeSwitcher } from "./theme-switcher";
import { UserMenu } from "./user-menu";

const link =
  "relative flex h-14 items-center text-sm outline-none transition-colors focus-visible:text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full";

export function TopNav({
  user,
  isAdmin,
  pendentes,
  children,
}: {
  user: { name: string; email: string };
  isAdmin: boolean;
  pendentes: number;
  /** Seletor de visão (server-fed). */
  children?: ReactNode;
}) {
  const path = usePathname();
  const emMais = navGrupos.some((g) => g.items.some((i) => ativo(path, i.url)));

  return (
    <header
      className="bg-background/85 sticky top-0 z-40 border-b backdrop-blur-md"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-7 px-4 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.035em] outline-none"
        >
          <span className="ring-livre size-3.5!" aria-hidden />
          financeiro
        </Link>

        <nav aria-label="Principal" className="hidden h-14 items-center gap-6 lg:flex">
          {navPrincipal.map((i) => {
            const on = ativo(path, i.url);
            return (
              <Link
                key={i.url}
                href={i.url}
                aria-current={on ? "page" : undefined}
                className={cn(
                  link,
                  on
                    ? "text-foreground font-medium after:bg-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {i.title}
              </Link>
            );
          })}
          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(
                link,
                "gap-1",
                emMais
                  ? "text-foreground font-medium after:bg-foreground"
                  : "text-muted-foreground hover:text-foreground data-[state=open]:text-foreground",
              )}
            >
              Mais <ChevronDown className="size-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" sideOffset={6} className="w-60">
              {navGrupos.map((g, n) => (
                <DropdownMenuGroup key={g.label}>
                  {n > 0 && <DropdownMenuSeparator />}
                  <DropdownMenuLabel className="label">{g.label}</DropdownMenuLabel>
                  {g.items
                    .filter((i) => isAdmin || !i.adminOnly)
                    .map((i) => (
                      <DropdownMenuItem key={i.url} asChild>
                        <Link
                          href={i.url}
                          className={cn(ativo(path, i.url) && "bg-accent font-medium")}
                        >
                          <i.icon strokeWidth={1.75} />
                          {i.title}
                        </Link>
                      </DropdownMenuItem>
                    ))}
                </DropdownMenuGroup>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          {children}
          <Link
            href="/confirmar"
            aria-label={`Confirmação${pendentes ? ` (${pendentes} pendentes)` : ""}`}
            className="text-muted-foreground hover:text-foreground hover:bg-muted relative hidden size-9 items-center justify-center rounded-md outline-none lg:flex"
          >
            <Inbox className="size-4" strokeWidth={1.75} />
            {pendentes > 0 && (
              <span className="bg-foreground text-background absolute top-1 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums">
                {pendentes > 9 ? "9+" : pendentes}
              </span>
            )}
          </Link>
          <ThemeSwitcher />
          <UserMenu user={user} />
          <Link
            href="/lancar"
            className="bg-primary text-primary-foreground hover:bg-primary/88 focus-visible:ring-ring/40 ml-1.5 hidden h-9 items-center gap-2 rounded-md pr-3.5 pl-3 text-sm font-medium outline-none focus-visible:ring-3 lg:inline-flex"
          >
            <span className="ring-livre" aria-hidden />
            Lançar
          </Link>
        </div>
      </div>
    </header>
  );
}
