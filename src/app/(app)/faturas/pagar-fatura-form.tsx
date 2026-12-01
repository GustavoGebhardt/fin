"use client";
/** Form de pagamento de fatura (transferência conta→cartão). */
import { useActionState } from "react";

import { Field, FieldError, SubmitButton } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Input } from "@/components/ui/input";
import { type FormState } from "@/lib/forms";

import { pagarFatura } from "./actions";

type Option = { id: string; name: string };

export function PagarFaturaForm({
  cartoes,
  contas,
}: {
  cartoes: Option[];
  contas: Option[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    pagarFatura,
    undefined,
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Cartão">
        <NativeSelect name="cartaoId" required>
          <option value="">Selecione…</option>
          {cartoes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Pagar com">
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
      <FieldError error={state?.error} />
      <SubmitButton pending={pending} pendingText="Pagando…">
        Pagar fatura
      </SubmitButton>
    </form>
  );
}
