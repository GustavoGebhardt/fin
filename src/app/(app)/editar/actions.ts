"use server";
/**
 * Server Action de edição de despesa simples: estorna o original e cria o
 * substituto na MESMA transação (append-only I2, sem estorno órfão).
 */
import { z } from "zod";
import { redirect } from "next/navigation";
import { verifySession } from "@/lib/dal";
import { editarDespesaSimples, getEntryForEdit } from "@/server/entries";
import {
  categoriaFolhaAtiva,
  contaAtivaDoTipo,
  ensureExpenseAccountForCategory,
} from "@/server/catalog";
import { montarDespesa } from "@/domain/entries";
import { dataCivil } from "@/domain/dates";
import { valorPositivo, type FormState } from "@/lib/forms";

const editarSchema = z.object({
  originalId: z.string().min(1, "ID do lançamento original ausente"),
  valor: z.string().min(1, "Informe o valor"),
  data: z.string().min(1, "Informe a data"),
  contaId: z.string().min(1, "Escolha a conta de origem"),
  categoriaId: z.string().min(1, "Escolha a categoria"),
  descricao: z.string().trim().optional(),
});

/**
 * Edita uma despesa simples: estorna o lançamento original e cria um novo
 * com os valores corrigidos. Preserva o invariante append-only (I2).
 * Só funciona para despesas simples (2 postings: despesa + corrente/cartão).
 */
export async function editarLancamento(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { user: autor } = await verifySession();

  const parsed = editarSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const { originalId, valor, data, contaId, categoriaId, descricao } =
    parsed.data;

  const entry = await getEntryForEdit(originalId);
  if (!entry) {
    return { error: "Lançamento não encontrado ou não editável" };
  }

  const cents = valorPositivo(valor);
  if (typeof cents !== "bigint") return { error: cents.erro };

  if (!(await contaAtivaDoTipo(contaId, ["corrente", "cartao"]))) {
    return { error: "Conta de origem inválida" };
  }
  if (!(await categoriaFolhaAtiva(categoriaId))) {
    return { error: "Categoria inválida" };
  }

  // Idempotente e fora da transação de edição (onConflictDoNothing).
  const despesaAccountId = await ensureExpenseAccountForCategory(categoriaId);
  const newPostings = montarDespesa({
    despesaAccountId,
    origemAccountId: contaId,
    valor: cents,
  });

  const resultado = await editarDespesaSimples({
    originalId,
    novo: {
      occurredOn: dataCivil(data),
      memo: descricao || undefined,
      createdBy: autor.id,
      postings: newPostings,
    },
  });
  if (resultado.error) return { error: resultado.error };

  redirect("/");
}
