/**
 * Contas reais (corrente, cartão, investimento): instituição, titulares e saldo.
 * Contas do sistema (despesa, renda, a_receber, ajuste) são criadas
 * automaticamente e ficam fora deste cadastro.
 */
import { PageHeader } from "@/components/page-header";
import { verifySession } from "@/lib/dal";
import { listContasReais } from "@/server/catalog";
import { listUsuarios } from "@/server/visao";
import { ContasList } from "./contas-list";

export const dynamic = "force-dynamic";

export default async function ContasPage() {
  await verifySession();
  const [contas, usuarios] = await Promise.all([
    listContasReais({ incluirArquivadas: true }),
    listUsuarios(),
  ]);

  return (
    <>
      <PageHeader
        title="Contas"
        description="Contas, cartões e investimentos de cada pessoa. Conta com mais de um titular é conjunta."
      />
      <ContasList
        contas={contas.map((c) => ({ ...c, saldo: c.saldo.toString() }))}
        usuarios={usuarios.map((u) => ({ id: u.id, name: u.name }))}
      />
    </>
  );
}
