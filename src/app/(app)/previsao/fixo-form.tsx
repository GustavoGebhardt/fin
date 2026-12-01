"use client";
/** Cadastro de um fixo recorrente (assinatura). */
import { useActionState } from "react";

import { Field, FieldError, SubmitButton } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Input } from "@/components/ui/input";
import { type FormState } from "@/lib/forms";

import { criarFixo } from "./actions";

type Option = { id: string; name: string; kind?: string };

export function FixoForm({
  categorias,
  contas,
}: {
  categorias: Option[];
  contas: Option[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    criarFixo,
    undefined,
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Descrição (ex.: Academia)">
        <Input name="descricao" required />
      </Field>
      <Field label="Valor mensal">
        <Input name="valor" inputMode="decimal" placeholder="0,00" required />
      </Field>
      <Field label="Categoria">
        <NativeSelect name="categoriaId" required>
          <option value="">Selecione…</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Cobrado em">
        <NativeSelect name="contaId" required>
          <option value="">Selecione…</option>
          {contas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} {c.kind === "cartao" ? "(crédito)" : "(débito)"}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <FieldError error={state?.error} />
      <SubmitButton pending={pending}>Adicionar fixo</SubmitButton>
    </form>
  );
}
