"use server";
/**
 * Aceite de convite: rota PÚBLICA — o token é a autorização.
 * Cria a conta, já entra com ela e vai para o início.
 */
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { auth, MIN_SENHA } from "@/lib/auth/auth";
import type { FormState } from "@/lib/forms";
import { aceitarConvite } from "@/server/invites";

const aceiteSchema = z
  .object({
    token: z.string().min(1),
    name: z.string().trim().min(1, "Informe seu nome").max(80),
    email: z.email("E-mail inválido").trim().toLowerCase(),
    password: z
      .string()
      .min(MIN_SENHA, `Senha precisa de pelo menos ${MIN_SENHA} caracteres`)
      .max(128),
    confirmar: z.string(),
  })
  .refine((d) => d.password === d.confirmar, { message: "As senhas não conferem" });

export async function aceitar(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = aceiteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const { token, name, email, password } = parsed.data;

  const r = await aceitarConvite({ token, name, email, password });
  if ("error" in r) return { error: r.error };

  await auth.api.signInEmail({ body: { email, password }, headers: await headers() });
  redirect("/");
}
