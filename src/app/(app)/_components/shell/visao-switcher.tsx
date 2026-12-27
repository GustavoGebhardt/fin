"use client";
/**
 * Seletor de visão: recorta os números pelos titulares escolhidos.
 * "Todos" = sem recorte. Tocar em Todos, Gustavo ou Amanda troca direto
 * para aquela visão.
 */
import { useOptimistic, useTransition } from "react";

import { cn, getInitials } from "@/lib/utils";
import { visaoAposClique } from "@/lib/visao-selecao";

import { definirVisao } from "../../actions";

type Usuario = { id: string; name: string };

export function VisaoSwitcher({
  usuarios,
  selecionados,
  todos,
}: {
  usuarios: Usuario[];
  selecionados: string[];
  todos: boolean;
}) {
  const [, startTransition] = useTransition();
  const [estado, setEstado] = useOptimistic({ selecionados, todos });

  if (usuarios.length < 2) return null;

  function aplicar(clique: "todos" | string) {
    const proxima = visaoAposClique(usuarios, clique);
    startTransition(async () => {
      setEstado({ selecionados: proxima.selecionados, todos: proxima.todos });
      await definirVisao(proxima.cookieIds);
    });
  }

  return (
    <div role="group" aria-label="Visão por titular" className="flex h-9 items-center gap-0.5 rounded-md border bg-card p-0.5">
      <button
        type="button"
        aria-pressed={estado.todos}
        onClick={() => aplicar("todos")}
        className={cn(
          "h-full rounded-[5px] px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
          estado.todos ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
        )}
      >
        Todos
      </button>
      {usuarios.map((u) => {
        const ativo = !estado.todos && estado.selecionados.includes(u.id);
        return (
          <button
            key={u.id}
            type="button"
            aria-pressed={ativo}
            title={u.name}
            onClick={() => aplicar(u.id)}
            className={cn(
              "flex h-full items-center gap-1.5 rounded-[5px] px-1 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring sm:pr-2.5",
              ativo ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span
              className={cn(
                "flex size-5.5 items-center justify-center rounded-full text-[9.5px] font-semibold",
                ativo ? "bg-foreground text-background" : "bg-muted",
              )}
            >
              {getInitials(u.name)}
            </span>
            <span className="hidden max-w-20 truncate sm:inline">{u.name.split(" ")[0]}</span>
          </button>
        );
      })}
    </div>
  );
}
