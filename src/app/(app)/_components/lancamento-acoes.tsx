"use client";
/** Menu de ações de um lançamento: editar (despesa simples) e estornar. */
import Link from "next/link";
import { useTransition } from "react";
import { MoreHorizontal, Pencil, Undo2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { estornarLancamento } from "../actions";

export function LancamentoAcoes({ id, editavel }: { id: string; editavel: boolean }) {
  const [pending, startTransition] = useTransition();

  function estornar() {
    const fd = new FormData();
    fd.set("id", id);
    startTransition(() => estornarLancamento(fd));
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Ações do lançamento" disabled={pending}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {editavel && (
          <DropdownMenuItem asChild>
            <Link href={`/editar/${id}`}>
              <Pencil /> Editar
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={estornar}>
          <Undo2 /> Estornar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
