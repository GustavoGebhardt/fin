"use server";
/** Server Action de renda: entrada de dinheiro é fluxo real, não ajuste (I6). */
import * as operacoes from "@/server/operacoes";
import { z } from "zod";
import { redirect } from "next/navigation";
import { verifySession } from "@/lib/dal";
import { valorPositivo, type FormState } from "@/lib/forms";

const rendaSchema = z.object({
  contaId: z.string().min(1, "Escolha a conta"),
  valor: z.string().min(1, "Informe o valor"),
  descricao: z.string().trim().optional(),
});

/** Entrada de renda: renda(−V) / conta(+V). Salário, freelance etc. */
export async function registrarRenda(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { user: autor } = await verifySession();
  const parsed = rendaSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const { contaId, valor, descricao } = parsed.data;
  const cents = valorPositivo(valor);
  if (typeof cents !== "bigint") return { error: cents.erro };

  const r = await operacoes.registrarRenda({ contaId, valor: cents, descricao }, autor.id);
  if ("error" in r) return { error: r.error };
  redirect("/");
}
