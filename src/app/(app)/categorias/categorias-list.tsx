"use client";

import { useEffect, useActionState, useState } from "react";

import { Field, FieldError, SubmitButton } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { type FormState } from "@/lib/forms";

import { salvarCategoria, arquivarCategoria, restaurarCategoria } from "./actions";

type Categoria = {
  id: string;
  name: string;
  parentId: string | null;
  valor: "necessidade" | "superfluo" | null;
  tempo: "fixo" | "variavel" | null;
  archived: boolean;
};

const valorLabel = { necessidade: "necessidade", superfluo: "supérfluo" } as const;
const tempoLabel = { fixo: "fixo", variavel: "variável" } as const;

function CategoriaModal({
  editing,
  grupos,
  defaultParentId,
  forceGroup,
  onClose,
}: {
  editing: Categoria | null;
  grupos: Categoria[];
  defaultParentId?: string;
  forceGroup?: boolean;
  onClose: () => void;
}) {
  const initialGroup = forceGroup ?? (editing ? editing.valor === null : false);
  const [grupo, setGrupo] = useState(initialGroup);
  const [state, dispatch, pending] = useActionState<FormState, FormData>(
    salvarCategoria,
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
            {editing
              ? grupo
                ? "Editar grupo"
                : "Editar categoria"
              : grupo
                ? "Novo grupo"
                : "Nova categoria"}
          </DialogTitle>
        </DialogHeader>
        <form action={dispatch} className="flex flex-col gap-4">
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <input type="hidden" name="isGroup" value={String(grupo)} />

          <Field label="Nome">
            <Input name="name" required defaultValue={editing?.name} />
          </Field>

          <Label className="flex items-center gap-2 font-normal">
            <Checkbox
              checked={grupo}
              onCheckedChange={(v) => setGrupo(v === true)}
            />
            É um grupo (sem classificação por eixo)
          </Label>

          {!grupo && (
            <>
              <Field label="Grupo pai (opcional)">
                <NativeSelect
                  name="parentId"
                  defaultValue={editing?.parentId ?? defaultParentId ?? ""}
                >
                  <option value="">Sem grupo</option>
                  {grupos.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>

              <div className="flex gap-3">
                <Field label="Valor">
                  <NativeSelect
                    name="valor"
                    required={!grupo}
                    defaultValue={editing?.valor ?? ""}
                  >
                    <option value="">Selecione…</option>
                    <option value="necessidade">Necessidade</option>
                    <option value="superfluo">Supérfluo</option>
                  </NativeSelect>
                </Field>
                <Field label="Tempo">
                  <NativeSelect
                    name="tempo"
                    required={!grupo}
                    defaultValue={editing?.tempo ?? ""}
                  >
                    <option value="">Selecione…</option>
                    <option value="fixo">Fixo</option>
                    <option value="variavel">Variável</option>
                  </NativeSelect>
                </Field>
              </div>
            </>
          )}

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

export function CategoriasList({
  categorias,
}: {
  categorias: Categoria[];
}) {
  const [editing, setEditing] = useState<Categoria | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [defaultParentId, setDefaultParentId] = useState<string | undefined>();
  const [forceGroup, setForceGroup] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const grupos = categorias.filter((c) => c.valor === null && !c.archived);
  const gruposArquivados = categorias.filter((c) => c.valor === null && c.archived);
  const folhasArquivadas = categorias.filter((c) => c.valor !== null && c.archived);

  const openNew = (parentId?: string) => {
    setEditing(null);
    setDefaultParentId(parentId);
    setForceGroup(false);
    setModalOpen(true);
  };

  const openNewGroup = () => {
    setEditing(null);
    setDefaultParentId(undefined);
    setForceGroup(true);
    setModalOpen(true);
  };

  const openEdit = (cat: Categoria) => {
    setEditing(cat);
    setDefaultParentId(undefined);
    setForceGroup(false);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditing(null);
    setDefaultParentId(undefined);
    setForceGroup(false);
  };

  const folhasDe = (grupoId: string) =>
    categorias.filter((c) => c.parentId === grupoId && !c.archived);

  const folhasSemGrupo = categorias.filter(
    (c) => c.valor !== null && c.parentId === null && !c.archived,
  );

  const FolhaRow = ({ f }: { f: Categoria }) => (
    <div className="flex items-center justify-between gap-3 py-2 text-sm">
      <span>{f.name}</span>
      <span className="flex items-center gap-2">
        {f.valor && (
          <span className="hidden gap-1 sm:flex">
            <Badge variant="outline">{valorLabel[f.valor]}</Badge>
            {f.tempo && <Badge variant="outline">{tempoLabel[f.tempo]}</Badge>}
          </span>
        )}
        <Button size="sm" variant="ghost" onClick={() => openEdit(f)}>
          Editar
        </Button>
        <form action={arquivarCategoria}>
          <input type="hidden" name="id" value={f.id} />
          <Button size="sm" variant="ghost">
            Arquivar
          </Button>
        </form>
      </span>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      {modalOpen && (
        /* key remonta o modal por alvo — o estado interno nasce do editing certo. */
        <CategoriaModal
          key={editing?.id ?? "nova"}
          editing={editing}
          grupos={grupos}
          defaultParentId={defaultParentId}
          forceGroup={forceGroup}
          onClose={closeModal}
        />
      )}

      {/* Grupos com suas folhas */}
      {grupos.map((g) => (
        <section key={g.id} className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              {g.name}
            </p>
            <span className="flex items-center gap-2">
              <Button size="sm" variant="ghost" onClick={() => openNew(g.id)}>
                + sub
              </Button>
              <Button size="sm" variant="ghost" onClick={() => openEdit(g)}>
                Editar
              </Button>
              <form action={arquivarCategoria}>
                <input type="hidden" name="id" value={g.id} />
                <Button size="sm" variant="ghost">
                  Arquivar
                </Button>
              </form>
            </span>
          </div>
          <div className="flex flex-col pl-4">
            {folhasDe(g.id).map((f, i) => (
              <div key={f.id}>
                {i > 0 && <Separator />}
                <FolhaRow f={f} />
              </div>
            ))}
          </div>
        </section>
      ))}

      {/* Folhas sem grupo */}
      {folhasSemGrupo.length > 0 && (
        <section className="flex flex-col gap-1">
          <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
            Sem grupo
          </p>
          <div className="flex flex-col">
            {folhasSemGrupo.map((f, i) => (
              <div key={f.id}>
                {i > 0 && <Separator />}
                <FolhaRow f={f} />
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="flex gap-3">
        <Button onClick={() => openNew()}>Nova categoria</Button>
        <Button variant="outline" onClick={openNewGroup}>
          Novo grupo
        </Button>
      </div>

      {(gruposArquivados.length > 0 || folhasArquivadas.length > 0) && (
        <section className="flex flex-col gap-2">
          <Button
            variant="link"
            size="sm"
            className="text-muted-foreground self-start px-0"
            onClick={() => setShowArchived((v) => !v)}
          >
            {showArchived ? "ocultar" : "mostrar"} arquivadas (
            {gruposArquivados.length + folhasArquivadas.length})
          </Button>
          {showArchived && (
            <ul className="flex flex-col">
              {[...gruposArquivados, ...folhasArquivadas].map((c) => (
                <li
                  key={c.id}
                  className="text-muted-foreground flex items-center justify-between gap-3 py-2 text-sm"
                >
                  <span className="line-through">
                    {c.name}
                    {c.valor === null && <span className="ml-2 text-xs">(grupo)</span>}
                  </span>
                  <form action={restaurarCategoria}>
                    <input type="hidden" name="id" value={c.id} />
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
