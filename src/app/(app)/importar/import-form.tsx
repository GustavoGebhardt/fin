"use client";
import { useActionState } from "react";

import { Field, FieldError, SubmitButton } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Input } from "@/components/ui/input";
import { type FormState } from "@/lib/forms";

import { importarArquivo } from "./actions";

type Conta = { id: string; name: string; kind: string; institution: string | null };

export function ImportForm({ contas }: { contas: Conta[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(importarArquivo, undefined);
  const correntes = contas.filter((c) => c.kind === "corrente");
  const cartoes = contas.filter((c) => c.kind === "cartao");

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Arquivo (OFX ou CSV)">
        <Input type="file" name="file" accept=".ofx,.csv,text/csv" required />
      </Field>
      <Field label="Para qual conta?">
        <NativeSelect name="contaId" defaultValue="">
          <option value="">Detectar pelo banco do arquivo</option>
          {correntes.length > 0 && (
            <optgroup label="Contas (extrato)">
              {correntes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </optgroup>
          )}
          {cartoes.length > 0 && (
            <optgroup label="Cartões (fatura)">
              {cartoes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </optgroup>
          )}
        </NativeSelect>
      </Field>
      <p className="text-muted-foreground -mt-2 text-xs">
        Detectar só funciona se houver uma única conta daquele banco e tipo.
      </p>
      <FieldError error={state?.error} />
      <SubmitButton pending={pending} pendingText="Importando…">
        Enviar para confirmação
      </SubmitButton>
    </form>
  );
}
