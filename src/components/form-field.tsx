"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

/** Campo padrão de formulário: rótulo + controle, empilhados. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Label className="flex flex-col items-stretch gap-2 text-sm">
      {label}
      {children}
    </Label>
  );
}

/** Erro de validação vindo do FormState da Server Action. */
export function FieldError({ error }: { error?: string }) {
  if (!error) return null;
  return <p className="text-destructive text-sm">{error}</p>;
}

/** Botão de submit com estado de envio. */
export function SubmitButton({
  pending,
  children,
  pendingText = "Salvando…",
}: {
  pending: boolean;
  children: ReactNode;
  pendingText?: string;
}) {
  return (
    <Button type="submit" disabled={pending}>
      {pending ? pendingText : children}
    </Button>
  );
}
