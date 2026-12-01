"use client";

import { useActionState } from "react";

import { editarLancamento } from "@/app/(app)/editar/actions";
import { Field, FieldError, SubmitButton } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Input } from "@/components/ui/input";
import { type FormState } from "@/lib/forms";

type Option = { id: string; name: string; kind?: string };

type EntryData = {
  id: string;
  occurredOn: Date;
  memo: string;
  valor: bigint;
  contaId: string;
  categoriaId: string | null;
};

export function EditarForm({
  entry,
  contas,
  categorias,
}: {
  entry: EntryData;
  contas: Option[];
  categorias: Option[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    editarLancamento,
    undefined,
  );

  const dataISO = entry.occurredOn.toISOString().slice(0, 10);
  const valorFormatado = (Number(entry.valor) / 100).toFixed(2).replace(".", ",");

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="originalId" value={entry.id} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Valor">
          <Input name="valor" inputMode="decimal" defaultValue={valorFormatado} required />
        </Field>
        <Field label="Data">
          <Input type="date" name="data" defaultValue={dataISO} required />
        </Field>
      </div>

      <Field label="Conta de origem">
        <NativeSelect name="contaId" required defaultValue={entry.contaId}>
          <option value="">Selecione…</option>
          {contas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} {c.kind === "cartao" ? "(crédito)" : "(débito)"}
            </option>
          ))}
        </NativeSelect>
      </Field>

      <Field label="Categoria">
        <NativeSelect name="categoriaId" required defaultValue={entry.categoriaId ?? ""}>
          <option value="">Selecione…</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </Field>

      <Field label="Descrição (opcional)">
        <Input name="descricao" defaultValue={entry.memo} />
      </Field>

      <FieldError error={state?.error} />

      <SubmitButton pending={pending}>Salvar edição</SubmitButton>
    </form>
  );
}
