/** Perfil: nome e senha do próprio usuário. */
import { PageHeader } from "@/components/page-header";
import { verifySession } from "@/lib/dal";

import { NomeForm, SenhaForm } from "./perfil-forms";

export const dynamic = "force-dynamic";

export default async function PerfilPage() {
  const session = await verifySession();
  return (
    <>
      <PageHeader title="Perfil" description={session.user.email} />
      <div className="grid max-w-3xl gap-4 md:grid-cols-2">
        <NomeForm name={session.user.name} />
        <SenhaForm />
      </div>
    </>
  );
}
