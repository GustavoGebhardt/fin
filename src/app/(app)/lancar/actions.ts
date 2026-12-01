"use server";
/**
 * Server Action do lançamento manual de despesa, com rateio/reembolso,
 * IOF (R8), parcelamento (R1b) e tags. Valores parseados sem float.
 */
import { z } from "zod";
import { redirect } from "next/navigation";
import { verifySession } from "@/lib/dal";
import { lancarDespesa } from "@/server/operacoes";
import { dataCivil } from "@/domain/dates";
import type { Cents } from "@/domain/money";
import { valorPositivo, type FormState } from "@/lib/forms";

const lancamentoSchema = z.object({
  valor: z.string().min(1, "Informe o valor"),
  data: z.string().min(1, "Informe a data"),
  contaId: z.string().min(1, "Escolha a conta de origem"),
  categoriaId: z.string().min(1, "Escolha a categoria"),
  descricao: z.string().trim().optional(),
  contraparteId: z.string().trim().optional(),
  reembolsavel: z.string().trim().optional(),
  parcelas: z.string().trim().optional(),
  iof: z.string().trim().optional(),
});

/** Lançamento manual de despesa, com rateio/reembolso opcional. */
export async function criarLancamentoManual(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { user: autor } = await verifySession();

  const parsed = lancamentoSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const { valor, data, contaId, categoriaId, descricao, contraparteId, reembolsavel, parcelas, iof } =
    parsed.data;

  const cents = valorPositivo(valor);
  if (typeof cents !== "bigint") return { error: cents.erro };

  let reembolso: Cents | undefined;
  if (contraparteId && reembolsavel) {
    const r = valorPositivo(reembolsavel);
    if (typeof r !== "bigint") return { error: `Reembolso: ${r.erro}` };
    reembolso = r;
  }
  let iofCents: Cents | undefined;
  if (iof) {
    const i = valorPositivo(iof);
    if (typeof i !== "bigint") return { error: `IOF: ${i.erro}` };
    iofCents = i;
  }

  const r = await lancarDespesa(
    {
      valor: cents,
      data: dataCivil(data),
      contaId,
      categoriaId,
      descricao,
      contraparteId: contraparteId || undefined,
      reembolsavel: reembolso,
      iof: iofCents,
      parcelas: parcelas ? Number(parcelas) : 1,
      tagIds: formData.getAll("tags").map(String).filter(Boolean),
    },
    autor.id,
  );
  if ("error" in r) return { error: r.error };
  redirect("/");
}
