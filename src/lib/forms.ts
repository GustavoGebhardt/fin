/**
 * Contrato compartilhado entre Server Actions e formulários (useActionState).
 * Aqui não pode entrar nada server-only: componentes client importam o tipo.
 */
import { parseReais, InvalidAmountError, type Cents } from "@/domain/money";

export type FormState = { error?: string; ok?: boolean } | undefined;

/** Parseia reais digitados e exige valor > 0; erro amigável para o formulário. */
export function valorPositivo(input: string): Cents | { erro: string } {
  let cents: Cents;
  try {
    cents = parseReais(input);
  } catch (e) {
    if (e instanceof InvalidAmountError) return { erro: "Valor inválido" };
    throw e;
  }
  if (cents <= 0n) return { erro: "O valor deve ser positivo" };
  return cents;
}
