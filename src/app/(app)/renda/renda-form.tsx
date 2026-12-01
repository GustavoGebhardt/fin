"use client";
import { useActionState } from "react";

import { Field, FieldError, SubmitButton } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Input } from "@/components/ui/input";
import { type FormState } from "@/lib/forms";

import { registrarRenda } from "./actions";

type Option = { id: string; name: string };

export function RendaForm({ contas }: { contas: Option[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    registrarRenda,
    undefined,
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Entra na conta">
        <NativeSelect name="contaId" required>
          <option value="">Selecione…</option>
          {contas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Valor">
        <Input name="valor" inputMode="decimal" placeholder="0,00" required />
      </Field>
      <Field label="Descrição (ex.: Salário 06/2026)">
        <Input name="descricao" />
      </Field>
      <FieldError error={state?.error} />
      <SubmitButton pending={pending} pendingText="Registrando…">
        Registrar entrada
      </SubmitButton>
    </form>
  );
}
