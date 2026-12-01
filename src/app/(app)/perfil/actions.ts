"use server";
/** Perfil do próprio usuário: nome e troca de senha (Better Auth). */
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { APIError } from "better-auth/api";
import { z } from "zod";

import { auth, MIN_SENHA } from "@/lib/auth/auth";
import { verifySession } from "@/lib/dal";
import type { FormState } from "@/lib/forms";

export async function salvarNome(_prev: FormState, formData: FormData): Promise<FormState> {
  await verifySession();
  const name = z.string().trim().min(1).max(80).safeParse(formData.get("name"));
  if (!name.success) return { error: "Informe o nome" };
  await auth.api.updateUser({ body: { name: name.data }, headers: await headers() });
  revalidatePath("/", "layout");
  return { ok: true };
}

const senhaSchema = z
  .object({
    atual: z.string().min(1, "Informe a senha atual"),
    nova: z.string().min(MIN_SENHA, `A nova senha precisa de pelo menos ${MIN_SENHA} caracteres`).max(128),
    confirma: z.string(),
  })
  .refine((d) => d.nova === d.confirma, { message: "As senhas não conferem" });

/** Troca a senha e encerra as OUTRAS sessões (a atual continua). */
export async function trocarSenha(_prev: FormState, formData: FormData): Promise<FormState> {
  await verifySession();
  const parsed = senhaSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  try {
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.atual,
        newPassword: parsed.data.nova,
        revokeOtherSessions: true,
      },
      headers: await headers(),
    });
  } catch (e) {
    if (e instanceof APIError) return { error: "Senha atual incorreta" };
    throw e;
  }
  return { ok: true };
}
