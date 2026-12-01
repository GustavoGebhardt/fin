/**
 * Shell autenticado (grupo de rotas). Barra superior com as telas da semana
 * e "Mais"; no celular, barra inferior com o Lançar no centro. A autorização
 * REAL continua na DAL de cada página/action; aqui a sessão alimenta o
 * usuário e a visão.
 */
import type { ReactNode } from "react";

import { getVisao, verifySession } from "@/lib/dal";
import { countPendingStaging } from "@/server/staging";

import { BottomNav } from "./_components/shell/bottom-nav";
import { TopNav } from "./_components/shell/top-nav";
import { VisaoSwitcher } from "./_components/shell/visao-switcher";

export default async function AppLayout({ children }: Readonly<{ children: ReactNode }>) {
  const [session, visao, pendentes] = await Promise.all([
    verifySession(),
    getVisao(),
    countPendingStaging(),
  ]);
  const isAdmin = session.user.role === "admin";

  return (
    <div className="flex min-h-dvh flex-col">
      <TopNav
        user={{ name: session.user.name ?? "Usuário", email: session.user.email ?? "" }}
        isAdmin={isAdmin}
        pendentes={pendentes}
      >
        <VisaoSwitcher
          usuarios={visao.usuarios.map((u) => ({ id: u.id, name: u.name }))}
          selecionados={visao.selecionados}
          todos={visao.todos}
        />
      </TopNav>
      <main className="pb-tabbar mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 pt-6 lg:pb-16 lg:px-8 lg:pt-10">
        {children}
      </main>
      <BottomNav pendentes={pendentes} isAdmin={isAdmin} />
    </div>
  );
}
