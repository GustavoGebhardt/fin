"use server";
/** Server Actions do CRUD de categorias: grupos e folhas com dois eixos. */
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/dal";
import {
  upsertCategoria,
  archiveCategoria,
  restoreCategoria,
} from "@/server/catalog";
import type { FormState } from "@/lib/forms";

const categoriaSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Informe o nome"),
  isGroup: z.string().optional(), // "true" se grupo
  parentId: z.string().optional(),
  valor: z.enum(["necessidade", "superfluo"]).optional(),
  tempo: z.enum(["fixo", "variavel"]).optional(),
});

export async function salvarCategoria(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await verifySession();
  const parsed = categoriaSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const { id, name, isGroup, parentId, valor, tempo } = parsed.data;
  const group = isGroup === "true";

  if (!group && (!valor || !tempo)) {
    return { error: "Folhas precisam de eixo Valor e Tempo" };
  }

  const result = await upsertCategoria({
    id,
    name,
    group,
    parentId: parentId || null,
    valor: valor ?? null,
    tempo: tempo ?? null,
  });
  if (result.error) return { error: result.error };

  revalidatePath("/categorias");
  return { ok: true };
}

export async function arquivarCategoria(formData: FormData) {
  await verifySession();
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  // O client valida antes de submeter; o retorno de erro do caso de uso
  // existe para chamadas diretas (POST) não deixarem estado inconsistente.
  await archiveCategoria(id);
  revalidatePath("/categorias");
}

export async function restaurarCategoria(formData: FormData) {
  await verifySession();
  const id = String(formData.get("id") ?? "");
  if (id) {
    await restoreCategoria(id);
    revalidatePath("/categorias");
  }
}
