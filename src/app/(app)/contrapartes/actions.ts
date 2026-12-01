"use server";
/** Server Actions de contrapartes: reembolso recebido (R9), baixa e CRUD. */
import * as operacoes from "@/server/operacoes";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/dal";
import { baixarAReceberDaContraparte } from "@/server/receivables";
import {
  upsertContraparte,
  setContraparteArchived,
} from "@/server/catalog";
import { valorPositivo, type FormState } from "@/lib/forms";

const reembolsoSchema = z.object({
  contraparteId: z.string().min(1, "Escolha a contraparte"),
  valor: z.string().min(1, "Informe o valor"),
  destinoId: z.string().min(1, "Escolha o destino"),
});

/** Registra um reembolso recebido (liquida a-receber) — destino conta/cartão (R9). */
export async function registrarReembolso(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { user: autor } = await verifySession();
  const parsed = reembolsoSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const { contraparteId, valor, destinoId } = parsed.data;
  const cents = valorPositivo(valor);
  if (typeof cents !== "bigint") return { error: cents.erro };

  const r = await operacoes.registrarReembolso(
    { contraparteId, destinoId, valor: cents },
    autor.id,
  );
  if ("error" in r) return { error: r.error };
  redirect("/contrapartes");
}

/** Baixa o a-receber de uma contraparte: vira despesa (perda). Manual. */
export async function baixarAReceber(formData: FormData) {
  const { user: autor } = await verifySession();
  const contraparteId = String(formData.get("contraparteId") ?? "");
  if (!contraparteId) return;
  await baixarAReceberDaContraparte(contraparteId, autor.id);
  revalidatePath("/contrapartes");
  revalidatePath("/");
}

// ─── CRUD ───────────────────────────────────────────────────────────────────

const contraparteSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Informe o nome"),
});

export async function salvarContraparte(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await verifySession();
  const parsed = contraparteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }

  const result = await upsertContraparte(parsed.data);
  if (result.error) return { error: result.error };

  revalidatePath("/contrapartes");
  return { ok: true };
}

export async function arquivarContraparte(formData: FormData) {
  await verifySession();
  const id = String(formData.get("id") ?? "");
  if (id) {
    await setContraparteArchived(id, true);
    revalidatePath("/contrapartes");
  }
}

export async function restaurarContraparte(formData: FormData) {
  await verifySession();
  const id = String(formData.get("id") ?? "");
  if (id) {
    await setContraparteArchived(id, false);
    revalidatePath("/contrapartes");
  }
}
