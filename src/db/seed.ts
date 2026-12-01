/**
 * Default data: the category tree (two axes per leaf) and the system accounts.
 * Applied at boot by `bootstrap.ts`; categories only on an empty database, so
 * renames and archives made in the app are never undone.
 */
import type { DbClient } from "./open";
import { accounts, categories } from "./schema";

const grupos = [
  { id: "mercado-casa", name: "Mercado & Casa" },
  { id: "saude", name: "Saúde" },
  { id: "alimentacao-fora", name: "Alimentação fora" },
  { id: "assinaturas", name: "Assinaturas & Compromissos" },
  { id: "lazer", name: "Lazer" },
  { id: "transporte", name: "Transporte" },
  { id: "trabalho", name: "Trabalho" },
  { id: "estudos-homelab", name: "Estudos / Homelab" },
];

type Leaf = {
  id: string;
  name: string;
  parentId: string | null;
  valor: "necessidade" | "superfluo";
  tempo: "fixo" | "variavel";
};

const folhas: Leaf[] = [
  { id: "mercado", name: "Mercado", parentId: "mercado-casa", valor: "necessidade", tempo: "variavel" },
  { id: "casa-manutencao", name: "Casa & Manutenção", parentId: "mercado-casa", valor: "necessidade", tempo: "variavel" },
  { id: "eletronicos", name: "Eletrônicos & Gadgets", parentId: "mercado-casa", valor: "superfluo", tempo: "variavel" },
  { id: "medico-farmacia", name: "Médico/Saúde · Farmácia", parentId: "saude", valor: "necessidade", tempo: "variavel" },
  { id: "cafe-lanches", name: "Café & Lanches", parentId: "alimentacao-fora", valor: "superfluo", tempo: "variavel" },
  { id: "restaurantes-delivery", name: "Restaurantes & Delivery", parentId: "alimentacao-fora", valor: "superfluo", tempo: "variavel" },
  { id: "bebidas-besteiras", name: "Bebidas & Besteiras", parentId: "alimentacao-fora", valor: "superfluo", tempo: "variavel" },
  { id: "academia", name: "Academia", parentId: "assinaturas", valor: "necessidade", tempo: "fixo" },
  { id: "barbearia", name: "Barbearia", parentId: "assinaturas", valor: "necessidade", tempo: "fixo" },
  { id: "streaming", name: "Streaming & Mídia", parentId: "assinaturas", valor: "superfluo", tempo: "fixo" },
  { id: "apps-ia", name: "Apps & IA pessoal", parentId: "assinaturas", valor: "superfluo", tempo: "fixo" },
  { id: "lazer-geral", name: "Jogos & Apps · Cinema · Viagem", parentId: "lazer", valor: "superfluo", tempo: "variavel" },
  { id: "combustivel-app", name: "Combustível / App", parentId: "transporte", valor: "necessidade", tempo: "variavel" },
  { id: "presentes", name: "Presentes", parentId: null, valor: "superfluo", tempo: "variavel" },
  { id: "imposto-das", name: "Imposto MEI (DAS)", parentId: "trabalho", valor: "necessidade", tempo: "fixo" },
  { id: "infra-servidores", name: "Infra & Servidores (AWS, Hetzner)", parentId: "estudos-homelab", valor: "superfluo", tempo: "fixo" },
];

/**
 * Contas do SISTEMA (sem titular). Contas reais — bancos, cartões, investimentos
 * de cada pessoa — são cadastradas pelo app em /contas: o seed não
 * presume quem usa o sistema.
 */
const contasDoSistema = [{ id: "renda", kind: "renda" as const, name: "Renda" }];

/** Inserts the default category tree on an empty database and ensures the system accounts exist. */
export async function seedDefaults(db: DbClient): Promise<void> {
  await db.insert(accounts).values(contasDoSistema).onConflictDoNothing();
  const [existing] = await db.select({ id: categories.id }).from(categories).limit(1);
  if (existing) return;
  await db.insert(categories).values(grupos).onConflictDoNothing();
  await db.insert(categories).values(folhas).onConflictDoNothing();
}
