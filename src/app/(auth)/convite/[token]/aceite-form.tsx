"use client";

import { useActionState } from "react";

import { Field, FieldError, SubmitButton } from "@/components/form-field";
import { Input } from "@/components/ui/input";
import type { FormState } from "@/lib/forms";

import { aceitar } from "./actions";

export function AceiteForm({ token, email }: { token: string; email: string | null }) {
  const [state, dispatch, pending] = useActionState<FormState, FormData>(aceitar, undefined);
  return (
    <form action={dispatch} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <Field label="Seu nome">
        <Input name="name" required autoComplete="name" />
      </Field>
      <Field label="E-mail">
        <Input
          name="email"
          type="email"
          required
          autoComplete="email"
          defaultValue={email ?? undefined}
          readOnly={!!email}
        />
      </Field>
      <Field label="Senha (mín. 12 caracteres)">
        <Input name="password" type="password" required minLength={12} autoComplete="new-password" />
      </Field>
      <Field label="Repita a senha">
        <Input name="confirmar" type="password" required minLength={12} autoComplete="new-password" />
      </Field>
      <FieldError error={state?.error} />
      <SubmitButton pending={pending} pendingText="Criando…">
        Criar acesso
      </SubmitButton>
    </form>
  );
}
