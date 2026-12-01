"use server";
/** Server Action de import de arquivo (OFX/CSV) → parser determinístico → staging. */
import { redirect } from "next/navigation";
import { importarExtrato, MAX_IMPORT_BYTES } from "@/server/operacoes";
import { verifySession } from "@/lib/dal";
import type { FormState } from "@/lib/forms";

/** Importa um arquivo (OFX/CSV), parseia (determinístico) e empilha no staging (I8). */
export async function importarArquivo(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await verifySession();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Selecione um arquivo" };
  }
  // Checa o tamanho antes de ler: o teto barra DoS por upload gigante.
  if (file.size > MAX_IMPORT_BYTES) {
    return { error: "Arquivo maior que 5 MB — não parece um extrato/fatura" };
  }
  const contaId = String(formData.get("contaId") ?? "") || undefined;
  const r = await importarExtrato({ conteudo: await file.text(), contaId });
  if ("error" in r) return { error: r.error };
  redirect("/confirmar");
}
