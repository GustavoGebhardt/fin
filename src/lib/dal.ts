/**
 * Data Access Layer — selo de arquitetura.
 *
 * Única porta entre a UI (Server Components / Server Actions) e o domínio/banco.
 * TODA leitura e TODA mutação passam por uma checagem de sessão aqui — Server
 * Actions são alcançáveis por POST direto, então autz não é opcional.
 *
 * `verifySession` é memoizada com `cache` do React para não repetir a checagem
 * no mesmo render pass.
 */
import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import {
  contasDosTitulares,
  listUsuarios,
  type ContasVisiveis,
} from "@/server/visao";

/** Cookie com os ids dos titulares da visão atual (vazio = todos). */
export const VISAO_COOKIE = "visao";

/** Garante usuário autenticado; redireciona para /login se não houver sessão. */
export const verifySession = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  return session;
});

/** Versão que não redireciona (para telas públicas decidirem o que mostrar). */
export const getOptionalSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/** Garante sessão de ADMIN (gestão de usuários). */
export const verifyAdmin = cache(async () => {
  const session = await verifySession();
  if (session.user.role !== "admin") redirect("/");
  return session;
});

/**
 * Visão atual: titulares selecionados e o recorte de contas que
 * as leituras usam. Ids desconhecidos no cookie são ignorados; nenhum válido
 * (ou todos) = sem recorte.
 */
export const getVisao = cache(async () => {
  await verifySession();
  const [usuarios, cookieStore] = await Promise.all([listUsuarios(), cookies()]);
  const pedidos = new Set(
    (cookieStore.get(VISAO_COOKIE)?.value ?? "").split(",").filter(Boolean),
  );
  const selecionados = usuarios.filter((u) => pedidos.has(u.id)).map((u) => u.id);
  const todos = selecionados.length === 0 || selecionados.length === usuarios.length;
  const contas: ContasVisiveis = todos ? null : await contasDosTitulares(selecionados);
  return {
    usuarios,
    selecionados: todos ? usuarios.map((u) => u.id) : selecionados,
    todos,
    contas,
  };
});
