"use client";
/** Todas as telas numa gaveta — o "Mais" do celular. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useState } from "react";

import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { ativo, navGrupos, navPrincipal, type NavItem } from "@/navigation/nav";

function Item({ item, path, onNavigate }: { item: NavItem; path: string; onNavigate: () => void }) {
  const on = ativo(path, item.url);
  return (
    <Link
      href={item.url}
      onClick={onNavigate}
      aria-current={on ? "page" : undefined}
      className={cn(
        "flex h-10 items-center gap-3 rounded-md px-2.5 text-sm outline-none focus-visible:bg-muted",
        on ? "bg-muted text-foreground font-medium" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <item.icon className="size-4" strokeWidth={1.75} />
      {item.title}
    </Link>
  );
}

export function NavSheet({ trigger, isAdmin }: { trigger: ReactNode; isAdmin: boolean }) {
  const path = usePathname();
  const [aberto, setAberto] = useState(false);
  const fechar = () => setAberto(false);
  return (
    <Sheet open={aberto} onOpenChange={setAberto}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent side="right" className="w-[85%] gap-0 overflow-y-auto p-0 sm:max-w-xs">
        <SheetHeader className="border-b px-5 py-4">
          <SheetTitle className="text-left text-[17px] font-semibold tracking-[-0.03em]">financeiro</SheetTitle>
        </SheetHeader>
        <nav aria-label="Todas as telas" className="flex flex-col gap-6 px-3 py-4">
          <div className="flex flex-col gap-0.5">
            {navPrincipal.map((i) => (
              <Item key={i.url} item={i} path={path} onNavigate={fechar} />
            ))}
          </div>
          {navGrupos.map((g) => (
            <div key={g.label} className="flex flex-col gap-0.5">
              <p className="label px-2.5 pb-1.5">{g.label}</p>
              {g.items
                .filter((i) => isAdmin || !i.adminOnly)
                .map((i) => (
                  <Item key={i.url} item={i} path={path} onNavigate={fechar} />
                ))}
            </div>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
