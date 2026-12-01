"use client";
import { useActionState } from "react";

import { Field, FieldError, SubmitButton } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Input } from "@/components/ui/input";
import { type FormState } from "@/lib/forms";

import { registrarAporte } from "./actions";

type Option = { id: string; name: string };

export function AporteForm({
  contas,
  investimentos,
}: {
  contas: Option[];
  investimentos: Option[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    registrarAporte,
    undefined,
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Da conta">
        <NativeSelect name="contaId" required>
          <option value="">Selecione…</option>
          {contas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Para o investimento">
        <NativeSelect name="investimentoId" required>
          <option value="">Selecione…</option>
          {investimentos.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Valor">
        <Input name="valor" inputMode="decimal" placeholder="0,00" required />
      </Field>
      <FieldError error={state?.error} />
      <SubmitButton pending={pending} pendingText="Aportando…">
        Registrar aporte
      </SubmitButton>
    </form>
  );
}
