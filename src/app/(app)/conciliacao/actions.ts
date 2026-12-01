"use server";
/** Server Action da conciliação (I3/S11): saldo real do banco vs derivado. */
import { conciliarConta } from "@/server/operacoes";
import { verifySession } from "@/lib/dal";
import { revalidatePath } from "next/cache";
import { parseReais } from "@/domain/money";

/** Concilia uma conta com o saldo real do banco (I3). Saldo inicial = 1ª conciliação. */
export async function conciliar(formData: FormData) {
  const { user: autor } = await verifySession();
  const contaId = String(formData.get("accountId") ?? "");
  const raw = String(formData.get("saldoReal") ?? "");
  if (!contaId || !raw) return;
  let saldoReal: bigint;
  try {
    saldoReal = parseReais(raw);
  } catch {
    // Form sem useActionState: valor inválido não tem canal de erro — o input
    // é type=text com máscara e o servidor apenas ignora (sem gravar nada).
    return;
  }
  await conciliarConta({ contaId, saldoReal }, autor.id);
  revalidatePath("/conciliacao");
  revalidatePath("/");
}
