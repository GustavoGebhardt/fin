"use server";
/** Server Actions do CRUD de contas (fase E). Tipo é imutável após criar. */
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/dal";
import { upsertConta, setContaArchived } from "@/server/catalog";
import { listUsuarios } from "@/server/visao";
import type { FormState } from "@/lib/forms";

const contaSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Informe o nome"),
  kind: z.enum(["corrente", "cartao", "investimento"]),
  institution: z.string().trim().max(60).optional(),
  cardClosingDay: z.string().optional(),
  cardDueDay: z.string().optional(),
});

export async function salvarConta(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await verifySession();
  const parsed = contaSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const { id, name, kind, institution, cardClosingDay, cardDueDay } = parsed.data;

  // Titulares: só ids de usuários reais; nenhum = conta "de todos".
  const usuarios = new Set((await listUsuarios()).map((u) => u.id));
  const titulares = formData.getAll("titulares").map(String).filter((t) => usuarios.has(t));

  const dia = (v?: string) => {
    const n = Number(v);
    return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
  };
  if (kind === "cartao" && (!dia(cardClosingDay) || !dia(cardDueDay))) {
    return { error: "Cartão precisa de dia de fechamento e de vencimento (1–31)" };
  }

  await upsertConta({
    id,
    name,
    kind,
    institution: institution || null,
    titulares,
    cardClosingDay: kind === "cartao" ? dia(cardClosingDay) : null,
    cardDueDay: kind === "cartao" ? dia(cardDueDay) : null,
  });
  revalidatePath("/contas");
  return { ok: true };
}

export async function arquivarConta(formData: FormData) {
  await verifySession();
  const id = String(formData.get("id") ?? "");
  if (id) await setContaArchived(id, true);
  revalidatePath("/contas");
}

export async function restaurarConta(formData: FormData) {
  await verifySession();
  const id = String(formData.get("id") ?? "");
  if (id) await setContaArchived(id, false);
  revalidatePath("/contas");
}
