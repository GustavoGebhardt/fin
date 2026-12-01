"use client";

import { useEffect, useActionState, useState } from "react";

import { Field, FieldError, SubmitButton } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { type FormState } from "@/lib/forms";

import { salvarContraparte, arquivarContraparte, restaurarContraparte } from "./actions";

type Contraparte = {
  id: string;
  name: string;
  archived: boolean;
};

function ContraparteModal({
  editing,
  onClose,
}: {
  editing: Contraparte | null;
  onClose: () => void;
}) {
  const [state, dispatch, pending] = useActionState<FormState, FormData>(
    salvarContraparte,
    undefined,
  );

  useEffect(() => {
    if (state?.ok) onClose();
  }, [state, onClose]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editing ? "Editar contraparte" : "Nova contraparte"}
          </DialogTitle>
        </DialogHeader>
        <form action={dispatch} className="flex flex-col gap-4">
          {editing && <input type="hidden" name="id" value={editing.id} />}

          <Field label="Nome">
            <Input name="name" required defaultValue={editing?.name} />
          </Field>

          <FieldError error={state?.error} />

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <SubmitButton pending={pending}>Salvar</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ContrapartesCrud({
  contrapartes,
}: {
  contrapartes: Contraparte[];
}) {
  const [editing, setEditing] = useState<Contraparte | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const ativas = contrapartes.filter((c) => !c.archived);
  const arquivadas = contrapartes.filter((c) => c.archived);

  const openNew = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (cp: Contraparte) => {
    setEditing(cp);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditing(null);
  };

  return (
    <div className="flex flex-col gap-4">
      {modalOpen && (
        /* key remonta o modal por alvo — o estado interno nasce do editing certo. */
        <ContraparteModal key={editing?.id ?? "nova"} editing={editing} onClose={closeModal} />
      )}

      <ul className="flex flex-col">
        {ativas.map((cp, i) => (
          <li key={cp.id}>
            {i > 0 && <Separator />}
            <div className="flex items-center justify-between gap-3 py-2 text-sm">
              <span>{cp.name}</span>
              <span className="flex items-center gap-2">
                <Button size="sm" variant="ghost" onClick={() => openEdit(cp)}>
                  Editar
                </Button>
                <form action={arquivarContraparte}>
                  <input type="hidden" name="id" value={cp.id} />
                  <Button size="sm" variant="ghost">
                    Arquivar
                  </Button>
                </form>
              </span>
            </div>
          </li>
        ))}
        {ativas.length === 0 && (
          <li className="text-muted-foreground py-2 text-sm">
            Nenhuma contraparte cadastrada.
          </li>
        )}
      </ul>

      <Button onClick={openNew} className="self-start">
        Nova contraparte
      </Button>

      {arquivadas.length > 0 && (
        <section className="flex flex-col gap-2">
          <Button
            variant="link"
            size="sm"
            className="text-muted-foreground self-start px-0"
            onClick={() => setShowArchived((v) => !v)}
          >
            {showArchived ? "ocultar" : "mostrar"} arquivadas ({arquivadas.length})
          </Button>
          {showArchived && (
            <ul className="flex flex-col">
              {arquivadas.map((cp) => (
                <li
                  key={cp.id}
                  className="text-muted-foreground flex items-center justify-between gap-3 py-2 text-sm"
                >
                  <span className="line-through">{cp.name}</span>
                  <form action={restaurarContraparte}>
                    <input type="hidden" name="id" value={cp.id} />
                    <Button size="sm" variant="ghost">
                      Restaurar
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
