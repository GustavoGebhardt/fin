"use client";
/** Form de reembolso recebido (liquida a-receber). useActionState p/ erro/pendente. */
import { useActionState } from "react";

import { Field, FieldError, SubmitButton } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Input } from "@/components/ui/input";
import { type FormState } from "@/lib/forms";

import { registrarReembolso } from "./actions";

type Option = { id: string; name: string; kind?: string };

export function ReembolsoForm({
  contrapartes,
  destinos,
}: {
  contrapartes: Option[];
  destinos: Option[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    registrarReembolso,
    undefined,
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="De quem">
        <NativeSelect name="contraparteId" required>
          <option value="">Selecione…</option>
          {contrapartes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Valor">
        <Input name="valor" inputMode="decimal" placeholder="0,00" required />
      </Field>
      <Field label="Destino">
        <NativeSelect name="destinoId" required>
          <option value="">Selecione…</option>
          {destinos.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} {c.kind === "cartao" ? "(abate a fatura)" : "(entra na conta)"}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <FieldError error={state?.error} />
      <SubmitButton pending={pending} pendingText="Registrando…">
        Registrar reembolso
      </SubmitButton>
    </form>
  );
}
