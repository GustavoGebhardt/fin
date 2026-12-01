"use client";
/**
 * Seletor de visão: recorta os números pelos titulares escolhidos.
 * "Todos" = sem recorte. Tocar num titular quando está em "Todos" isola ele;
 * tocar em outros soma à seleção.
 */
import { useOptimistic, useTransition } from "react";

import { cn, getInitials } from "@/lib/utils";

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

  function aplicar(ids: string[]) {
    const novoTodos = ids.length === 0 || ids.length === usuarios.length;
    startTransition(async () => {
      setEstado({ selecionados: novoTodos ? usuarios.map((u) => u.id) : ids, todos: novoTodos });
      await definirVisao(novoTodos ? [] : ids);
    });
  }

  function alternar(id: string) {
    if (estado.todos) return aplicar([id]);
    const atual = new Set(estado.selecionados);
    if (atual.has(id)) atual.delete(id);
    else atual.add(id);
    aplicar([...atual]);
  }

  return (
    <div role="group" aria-label="Visão por titular" className="flex h-9 items-center gap-0.5 rounded-md border bg-card p-0.5">
      <button
        type="button"
        aria-pressed={estado.todos}
        onClick={() => aplicar([])}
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
            onClick={() => alternar(u.id)}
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
