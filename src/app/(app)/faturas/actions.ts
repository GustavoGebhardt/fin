"use server";
/** Server Action de pagamento de fatura (S9): transferência conta→cartão. */
import * as operacoes from "@/server/operacoes";
import { z } from "zod";
import { redirect } from "next/navigation";
import { verifySession } from "@/lib/dal";
import { valorPositivo, type FormState } from "@/lib/forms";

const pagamentoFaturaSchema = z.object({
  cartaoId: z.string().min(1, "Escolha o cartão"),
  contaId: z.string().min(1, "Escolha a conta de origem"),
  valor: z.string().min(1, "Informe o valor"),
});

/** Pagamento de fatura: transferência conta→cartão (reduz a dívida). */
export async function pagarFatura(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { user: autor } = await verifySession();
  const parsed = pagamentoFaturaSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const { cartaoId, contaId, valor } = parsed.data;
  const cents = valorPositivo(valor);
  if (typeof cents !== "bigint") return { error: cents.erro };

  const r = await operacoes.pagarFatura({ cartaoId, contaId, valor: cents }, autor.id);
  if ("error" in r) return { error: r.error };
  redirect("/faturas");
}
