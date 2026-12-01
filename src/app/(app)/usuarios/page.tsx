/**
 * Usuários: o admin convida quem mais usa o app. Todos veem e
 * alteram os mesmos dados; só admin gerencia usuários e convites.
 */
import { PageHeader } from "@/components/page-header";
import { verifyAdmin } from "@/lib/dal";
import { listConvites } from "@/server/invites";
import { listUsuarios } from "@/server/visao";

import { UsuariosList } from "./usuarios-list";

export const dynamic = "force-dynamic";

export default async function UsuariosPage() {
  const session = await verifyAdmin();
  const [usuarios, convites] = await Promise.all([listUsuarios(), listConvites()]);
  return (
    <>
      <PageHeader
        title="Usuários"
        description="Quem acessa o app. Todos enxergam e alteram as mesmas contas e lançamentos; a visão por titular só recorta os números."
      />
      <UsuariosList
        usuarios={usuarios.map((u) => ({ id: u.id, name: u.name, email: u.email, admin: u.role === "admin" }))}
        convites={convites
          .filter((c) => c.status === "pendente")
          .map((c) => ({
            id: c.id,
            email: c.email,
            admin: c.role === "admin",
            expiraEm: c.expiresAt.toISOString(),
          }))}
        euId={session.user.id}
      />
    </>
  );
}
