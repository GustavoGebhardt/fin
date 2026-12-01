"use server";
/** Server Action de aporte (S13): investimento não é despesa (I6). */
import * as operacoes from "@/server/operacoes";
import { z } from "zod";
import { redirect } from "next/navigation";
import { verifySession } from "@/lib/dal";
import { valorPositivo, type FormState } from "@/lib/forms";

const aporteSchema = z.object({
  contaId: z.string().min(1, "Escolha a conta de origem"),
  investimentoId: z.string().min(1, "Escolha o investimento"),
  valor: z.string().min(1, "Informe o valor"),
});

/** Aporte: transferência conta→investimento (I6 — investimento não é despesa). */
export async function registrarAporte(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { user: autor } = await verifySession();
  const parsed = aporteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const { contaId, investimentoId, valor } = parsed.data;
  const cents = valorPositivo(valor);
  if (typeof cents !== "bigint") return { error: cents.erro };

  const r = await operacoes.registrarAporte({ contaId, investimentoId, valor: cents }, autor.id);
  if ("error" in r) return { error: r.error };
  redirect("/investimentos");
}
