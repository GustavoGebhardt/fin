"use server";
/**
 * Gestão de usuários — só admin. Entrada por convite
 * (src/server/invites.ts); o resto delega ao plugin admin do Better Auth, que
 * revalida o papel do chamador — a checagem aqui é a primeira linha.
 */
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { APIError } from "better-auth/api";
import { z } from "zod";

import { auth, MIN_SENHA as SENHA_MIN } from "@/lib/auth/auth";
import { appUrl } from "@/lib/env";
import { verifyAdmin } from "@/lib/dal";
import type { FormState } from "@/lib/forms";
import { listUsuarios } from "@/server/visao";
import { criarConvite, revogarConvite } from "@/server/invites";

function mensagem(e: unknown): string {
  if (e instanceof APIError) return e.body?.message ?? "Operação recusada";
  throw e;
}

export type ConviteState = { error?: string; link?: string; expiraEm?: string } | undefined;

const conviteSchema = z.object({
  email: z.union([z.literal(""), z.email("E-mail inválido")]).optional(),
  validadeDias: z.coerce.number().int().min(1).max(30).default(7),
  admin: z.string().optional(),
});

/**
 * Gera um link de convite de uso único. A pessoa escolhe nome e a própria
 * senha ao abrir o link — o admin nunca define senha de ninguém.
 */
export async function convidar(_prev: ConviteState, formData: FormData): Promise<ConviteState> {
  const session = await verifyAdmin();
  const parsed = conviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const { email, validadeDias, admin } = parsed.data;
  const { token, expiresAt } = await criarConvite({
    email: email || undefined,
    role: admin === "on" ? "admin" : "user",
    criadoPor: session.user.id,
    validadeDias,
  });
  revalidatePath("/usuarios");
  return { link: `${appUrl()}/convite/${token}`, expiraEm: expiresAt.toISOString() };
}

/** Revoga um convite ainda não usado. */
export async function revogar(formData: FormData) {
  await verifyAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await revogarConvite(id);
  revalidatePath("/usuarios");
}

const senhaSchema = z.object({
  userId: z.string().min(1),
  password: z.string().min(SENHA_MIN, `Senha precisa de pelo menos ${SENHA_MIN} caracteres`).max(128),
});

/** Define nova senha para outro usuário e derruba as sessões dele. */
export async function redefinirSenha(_prev: FormState, formData: FormData): Promise<FormState> {
  await verifyAdmin();
  const parsed = senhaSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const h = await headers();
  try {
    await auth.api.setUserPassword({
      body: { userId: parsed.data.userId, newPassword: parsed.data.password },
      headers: h,
    });
    await auth.api.revokeUserSessions({ body: { userId: parsed.data.userId }, headers: h });
  } catch (e) {
    return { error: mensagem(e) };
  }
  return { ok: true };
}

/** Promove/rebaixa. Nunca deixa o sistema sem admin. */
export async function alterarPapel(formData: FormData) {
  const session = await verifyAdmin();
  const userId = String(formData.get("userId") ?? "");
  const role = formData.get("role") === "admin" ? "admin" : "user";
  if (!userId || userId === session.user.id) return; // não rebaixa a si mesmo
  await auth.api.setRole({ body: { userId, role }, headers: await headers() });
  revalidatePath("/usuarios");
}

/**
 * Remove o acesso de um usuário. Os lançamentos dele ficam (autor vira nulo) e
 * as contas perdem esse titular — os dados são da casa, não da pessoa.
 */
export async function removerUsuario(formData: FormData) {
  const session = await verifyAdmin();
  const userId = String(formData.get("userId") ?? "");
  if (!userId || userId === session.user.id) return;
  const usuarios = await listUsuarios();
  if (!usuarios.some((u) => u.id === userId)) return;
  await auth.api.removeUser({ body: { userId }, headers: await headers() });
  revalidatePath("/usuarios");
  revalidatePath("/", "layout");
}
