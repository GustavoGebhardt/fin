"use server";
/**
 * Server Actions do dashboard. Cada action é um controller fino:
 * verifySession() ANTES de mutar → caso de uso em @/server → revalidate.
 */
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { verifySession, VISAO_COOKIE } from "@/lib/dal";
import { estornarEntry } from "@/server/entries";

/** Estorna um lançamento (reversão append-only). */
export async function estornarLancamento(formData: FormData) {
  const { user: autor } = await verifySession();
  const id = String(formData.get("id") ?? "");
  if (id) await estornarEntry(id, undefined, autor.id);
  revalidatePath("/");
}

/**
 * Define a visão por titular. Preferência de exibição, não de
 * segurança: todo usuário enxerga tudo. Lista vazia = todos.
 */
export async function definirVisao(userIds: string[]) {
  await verifySession();
  const ids = z.array(z.string().max(64)).max(50).parse(userIds);
  const store = await cookies();
  if (ids.length === 0) store.delete(VISAO_COOKIE);
  else
    store.set(VISAO_COOKIE, ids.join(","), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  revalidatePath("/", "layout");
}
