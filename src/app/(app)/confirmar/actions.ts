"use server";
/** Server Actions da fila de confirmação (S12/I7): aprovar ou descartar staging. */
import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/dal";
import { confirmStaging, discardStaging } from "@/server/staging";

/** Confirma um lançamento do staging para o ledger (I7). */
export async function confirmarLancamento(formData: FormData) {
  const { user: autor } = await verifySession();
  const id = String(formData.get("id") ?? "");
  const categoriaId = String(formData.get("categoriaId") ?? "") || undefined;
  const fixoId = String(formData.get("fixoId") ?? "") || undefined;
  if (id) await confirmStaging(id, categoriaId, autor.id, fixoId);
  revalidatePath("/confirmar");
  revalidatePath("/previsao");
  revalidatePath("/");
}

/** Descarta um lançamento do staging. */
export async function descartarLancamento(formData: FormData) {
  await verifySession();
  const id = String(formData.get("id") ?? "");
  if (id) await discardStaging(id);
  revalidatePath("/confirmar");
}
