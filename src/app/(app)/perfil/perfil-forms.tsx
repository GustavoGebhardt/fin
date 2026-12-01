"use client";

import { useActionState } from "react";

import { Field, FieldError, SubmitButton } from "@/components/form-field";
import { Input } from "@/components/ui/input";
import type { FormState } from "@/lib/forms";

import { salvarNome, trocarSenha } from "./actions";

const cartao = "bg-card ring-foreground/8 flex flex-col gap-4 rounded-2xl p-5 ring-1";

export function NomeForm({ name }: { name: string }) {
  const [state, dispatch, pending] = useActionState<FormState, FormData>(salvarNome, undefined);
  return (
    <form action={dispatch} className={cartao}>
      <h2 className="font-semibold">Seu nome</h2>
      <Field label="Nome">
        <Input name="name" defaultValue={name} required autoComplete="name" />
      </Field>
      <FieldError error={state?.error} />
      {state?.ok && <p className="text-positive text-sm">Nome salvo.</p>}
      <div>
        <SubmitButton pending={pending}>Salvar nome</SubmitButton>
      </div>
    </form>
  );
}

export function SenhaForm() {
  const [state, dispatch, pending] = useActionState<FormState, FormData>(trocarSenha, undefined);
  return (
    <form action={dispatch} className={cartao}>
      <div>
        <h2 className="font-semibold">Trocar senha</h2>
        <p className="text-muted-foreground text-sm">Outros aparelhos conectados serão desconectados.</p>
      </div>
      <Field label="Senha atual">
        <Input name="atual" type="password" required autoComplete="current-password" />
      </Field>
      <Field label="Nova senha">
        <Input name="nova" type="password" required minLength={12} autoComplete="new-password" />
      </Field>
      <Field label="Repita a nova senha">
        <Input name="confirma" type="password" required minLength={12} autoComplete="new-password" />
      </Field>
      <FieldError error={state?.error} />
      {state?.ok && <p className="text-positive text-sm">Senha trocada.</p>}
      <div>
        <SubmitButton pending={pending}>Trocar senha</SubmitButton>
      </div>
    </form>
  );
}
