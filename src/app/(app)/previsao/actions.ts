"use server";
/** Server Actions da previsão do mês (R6/S2): fixos recorrentes e ocorrências. */
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/dal";
import * as operacoes from "@/server/operacoes";
import { valorPositivo, type FormState } from "@/lib/forms";

const fixoSchema = z.object({
  id: z.string().optional(),
  descricao: z.string().trim().min(1, "Informe a descrição"),
  categoriaId: z.string().min(1, "Escolha a categoria"),
  contaId: z.string().min(1, "Escolha a conta/cartão"),
  valor: z.string().min(1, "Informe o valor"),
  tipoValor: z.enum(["exato", "estimado"]).optional(),
  diaPrevisto: z.string().optional(),
  observacao: z.string().optional(),
  inicio: z.string().optional(),
});

function revalidarFixos() {
  revalidatePath("/previsao");
  revalidatePath("/");
}

function camposFixo(formData: FormData) {
  return fixoSchema.safeParse(Object.fromEntries(formData));
}

function diaPrevistoDe(raw?: string): number | null | { error: string } {
  const t = raw?.trim() ?? "";
  if (!t) return null;
  const n = Number(t);
  if (!Number.isInteger(n) || n < 1 || n > 31) return { error: "Dia previsto deve estar entre 1 e 31" };
  return n;
}

function inicioDe(raw?: string): string | null | { error: string } {
  const t = raw?.trim() ?? "";
  if (!t) return null;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(t)) return { error: "Mês de início inválido (use AAAA-MM)" };
  return t;
}

/** Cadastra um fixo recorrente (assinatura) — alimenta o piso do mês (R6). */
export async function criarFixo(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await verifySession();
  const parsed = camposFixo(formData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const cents = valorPositivo(parsed.data.valor);
  if (typeof cents !== "bigint") return { error: cents.erro };
  const dia = diaPrevistoDe(parsed.data.diaPrevisto);
  if (dia && typeof dia === "object") return dia;
  const inicio = inicioDe(parsed.data.inicio);
  if (inicio && typeof inicio === "object") return inicio;

  const r = await operacoes.criarFixo({
    descricao: parsed.data.descricao,
    categoriaId: parsed.data.categoriaId,
    contaId: parsed.data.contaId,
    valor: cents,
    tipoValor: parsed.data.tipoValor ?? "exato",
    diaPrevisto: dia,
    observacao: parsed.data.observacao,
    inicio,
  });
  if ("error" in r) return { error: r.error };
  redirect("/previsao");
}

/** Edita um fixo já cadastrado. */
export async function editarFixo(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await verifySession();
  const parsed = camposFixo(formData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const id = parsed.data.id?.trim() ?? "";
  if (!id) return { error: "Fixo inválido" };
  const cents = valorPositivo(parsed.data.valor);
  if (typeof cents !== "bigint") return { error: cents.erro };
  const dia = diaPrevistoDe(parsed.data.diaPrevisto);
  if (dia && typeof dia === "object") return dia;
  const inicio = inicioDe(parsed.data.inicio);
  if (inicio && typeof inicio === "object") return inicio;

  const r = await operacoes.editarFixo(id, {
    descricao: parsed.data.descricao,
    categoriaId: parsed.data.categoriaId,
    contaId: parsed.data.contaId,
    valor: cents,
    tipoValor: parsed.data.tipoValor ?? "exato",
    diaPrevisto: dia,
    observacao: parsed.data.observacao,
    inicio,
  });
  if ("error" in r) return { error: r.error };
  revalidarFixos();
  return { ok: true };
}

export async function arquivarFixo(formData: FormData) {
  await verifySession();
  const id = String(formData.get("id") ?? "");
  if (id) await operacoes.arquivarFixo(id, true);
  revalidarFixos();
}

export async function restaurarFixo(formData: FormData) {
  await verifySession();
  const id = String(formData.get("id") ?? "");
  if (id) await operacoes.arquivarFixo(id, false);
  revalidarFixos();
}

/** Lança a ocorrência do mês de um fixo recorrente, com valor faturado opcional. */
export async function lancarFixoDoMes(formData: FormData) {
  const { user: autor } = await verifySession();
  const id = String(formData.get("recurringId") ?? "");
  const valorRaw = String(formData.get("valor") ?? "").trim();
  let valorFaturado: bigint | undefined;
  if (valorRaw) {
    const cents = valorPositivo(valorRaw);
    if (typeof cents !== "bigint") return;
    valorFaturado = cents;
  }
  if (id) await operacoes.lancarFixoDoMes(id, autor.id, valorFaturado);
  revalidarFixos();
}
