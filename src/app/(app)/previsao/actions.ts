"use server";
/** Server Actions da previsão do mês (R6/S2): fixos recorrentes e ocorrências. */
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/dal";
import * as operacoes from "@/server/operacoes";
import { registrarOcorrenciaFixo } from "@/server/recurring";
import { valorPositivo, type FormState } from "@/lib/forms";

const fixoSchema = z.object({
  descricao: z.string().trim().min(1, "Informe a descrição"),
  categoriaId: z.string().min(1, "Escolha a categoria"),
  contaId: z.string().min(1, "Escolha a conta/cartão"),
  valor: z.string().min(1, "Informe o valor"),
});

/** Cadastra um fixo recorrente (assinatura) — alimenta o piso do mês (R6). */
export async function criarFixo(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await verifySession();
  const parsed = fixoSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const cents = valorPositivo(parsed.data.valor);
  if (typeof cents !== "bigint") return { error: cents.erro };

  const r = await operacoes.criarFixo({
    descricao: parsed.data.descricao,
    categoriaId: parsed.data.categoriaId,
    contaId: parsed.data.contaId,
    valor: cents,
  });
  if ("error" in r) return { error: r.error };
  redirect("/previsao");
}

/** Lança a ocorrência do mês de um fixo recorrente (botão de 1 clique). */
export async function lancarFixoDoMes(formData: FormData) {
  const { user: autor } = await verifySession();
  const id = String(formData.get("recurringId") ?? "");
  if (id) await registrarOcorrenciaFixo(id, autor.id);
  revalidatePath("/previsao");
  revalidatePath("/");
}
