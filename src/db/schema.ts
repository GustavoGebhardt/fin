/**
 * Schema do banco (Drizzle + SQLite).
 *
 * Núcleo: ledger de partidas dobradas. Dinheiro em INTEGER de
 * centavos lido como `bigint` no JS (`cents`, src/db/types.ts),
 * casando com o tipo `Cents` do domínio. Enums são TEXT com CHECK.
 *
 */
import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
  primaryKey,
  check,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";
import { bool, cents, civilDate, createdAt } from "./types";

// Re-exporta as tabelas de auth para um único ponto de schema (Drizzle/Better Auth).
export * from "./auth-schema";
import { user } from "./auth-schema";

/** Tipos de conta — espelha AccountKind do domínio (src/domain/ledger.ts). */
export const ACCOUNT_KINDS = [
  "corrente",
  "cartao",
  "investimento",
  "despesa",
  "renda",
  "a_receber",
  "ajuste",
] as const;

/** Eixos ortogonais da categoria. Preenchidos nas FOLHAS. */
export const VALOR_AXIS = ["necessidade", "superfluo"] as const;
export const TEMPO_AXIS = ["fixo", "variavel"] as const;

/** Categoria hierárquica; a folha carrega os dois eixos (Pergunta A e B). */
export const categories = sqliteTable("categories", {
  id: text("id").primaryKey(), // slug estável
  name: text("name").notNull(),
  parentId: text("parent_id").references((): AnySQLiteColumn => categories.id),
  // Eixos só nas folhas (grupos ficam nulos).
  valor: text("valor", { enum: VALOR_AXIS }),
  tempo: text("tempo", { enum: TEMPO_AXIS }),
  archived: bool("archived").notNull().default(false),
}, (t) => [
  check("categories_valor_ck", sql`${t.valor} is null or ${t.valor} in ('necessidade', 'superfluo')`),
  check("categories_tempo_ck", sql`${t.tempo} is null or ${t.tempo} in ('fixo', 'variavel')`),
]);

/** Contraparte: pessoa com saldo de mão dupla (reembolsos). */
export const counterparties = sqliteTable("counterparties", {
  id: text("id").primaryKey(), // slug estável
  name: text("name").notNull(),
  archived: bool("archived").notNull().default(false),
  createdAt: createdAt(),
});

export const accounts = sqliteTable("accounts", {
  id: text("id").primaryKey(),
  kind: text("kind", { enum: ACCOUNT_KINDS }).notNull(),
  name: text("name").notNull(),
  // Ciclo do cartão (R1) — nulo para contas que não são cartão.
  cardClosingDay: integer("card_closing_day"),
  cardDueDay: integer("card_due_day"),
  // Para contas de despesa: a categoria (dois eixos) à qual pertencem.
  categoryId: text("category_id").references(() => categories.id),
  // Para contas a_receber: a contraparte dona do saldo.
  counterpartyId: text("counterparty_id").references(() => counterparties.id),
  // Banco/instituição (Nubank, Sicredi, Mercado Pago…) — identidade visual e
  // casamento de extratos importados com a conta certa.
  institution: text("institution"),
  archived: bool("archived").notNull().default(false),
  createdAt: createdAt(),
}, (t) => [
  check(
    "accounts_kind_ck",
    sql`${t.kind} in ('corrente', 'cartao', 'investimento', 'despesa', 'renda', 'a_receber', 'ajuste')`,
  ),
]);

/**
 * Titulares de uma conta real (corrente/cartão/investimento). Uma
 * conta com vários titulares é conjunta. Conta sem titular é "de todos".
 * Titularidade só filtra a VISÃO; todo usuário enxerga e altera tudo.
 */
export const accountHolders = sqliteTable(
  "account_holders",
  {
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.accountId, t.userId] }),
    index("account_holders_user_idx").on(t.userId),
  ],
);

/** Tipo do valor cadastrado do fixo: exato ou estimado/variável (luz, água, gás). */
export const AMOUNT_KIND = ["exato", "estimado"] as const;

/** Despesa fixa recorrente (assinatura) — base do piso fixo do mês (R6). */
export const recurringExpenses = sqliteTable("recurring_expenses", {
  id: text("id").primaryKey(),
  description: text("description").notNull(),
  categoryId: text("category_id")
    .notNull()
    .references(() => categories.id),
  // Conta/cartão onde a cobrança cai.
  accountId: text("account_id")
    .notNull()
    .references(() => accounts.id),
  amountCents: cents("amount_cents").notNull(),
  // Valor cadastrado é o previsto; `estimado` avisa que o faturado pode diferir.
  amountKind: text("amount_kind", { enum: AMOUNT_KIND }).notNull().default("exato"),
  // Dia previsto/vencimento no mês (1–31), só informativo.
  dueDay: integer("due_day"),
  note: text("note"),
  // Mês de início YYYY-MM: antes disso o fixo não entra na previsão.
  startsAt: text("starts_at"),
  active: bool("active").notNull().default(true),
  createdAt: createdAt(),
}, (t) => [
  check("recurring_expenses_amount_kind_ck", sql`${t.amountKind} in ('exato', 'estimado')`),
  check(
    "recurring_expenses_due_day_ck",
    sql`${t.dueDay} is null or (${t.dueDay} >= 1 and ${t.dueDay} <= 31)`,
  ),
  check(
    "recurring_expenses_starts_at_ck",
    sql`${t.startsAt} is null or ${t.startsAt} glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]'`,
  ),
]);

/** Evento contábil: agrupa lançamentos que fecham em zero. */
export const ledgerEntries = sqliteTable("ledger_entries", {
  id: text("id").primaryKey(),
  // Data da compra/ocorrência (data de comportamento — Pergunta A).
  occurredOn: civilDate("occurred_on").notNull(),
  memo: text("memo"),
  // Liga uma ocorrência ao seu fixo recorrente (para saber o que já foi lançado no mês).
  recurringExpenseId: text("recurring_expense_id").references(
    () => recurringExpenses.id,
  ),
  // Se preenchido, este evento é o ESTORNO (reversão) de outro (append-only).
  reversalOfEntryId: text("reversal_of_entry_id").references(
    (): AnySQLiteColumn => ledgerEntries.id,
  ),
  // Quem registrou (auditoria multiusuário). Nulo: seed ou usuário removido.
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [
  // No máximo UM estorno por lançamento: a checagem na aplicação tem race
  // (duas requisições simultâneas); o banco é quem garante (I2).
  uniqueIndex("ledger_entries_reversal_of_uq").on(t.reversalOfEntryId),
  // Most reads are "entries in a period" or "latest entries".
  index("ledger_entries_occurred_on_idx").on(t.occurredOn),
]);

/**
 * Plano de parcelamento (R1b): pai que projeta as parcelas-filhas. As parcelas
 * realizadas viram lançamentos no ledger; as futuras são projeções.
 */
export const installmentPlans = sqliteTable("installment_plans", {
  id: text("id").primaryKey(),
  description: text("description"),
  cardAccountId: text("card_account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "restrict" }),
  categoryId: text("category_id")
    .notNull()
    .references(() => categories.id, { onDelete: "restrict" }),
  totalCents: cents("total_cents").notNull(),
  count: integer("count").notNull(),
  firstDate: civilDate("first_date").notNull(),
  // Quantas parcelas já viraram lançamento real (default 1 — a 1ª no ato da compra).
  realizadas: integer("realizadas").notNull().default(1),
  createdAt: createdAt(),
});

/** Lançamento (posting): unidade atômica. amount = centavos com sinal. */
export const postings = sqliteTable(
  "postings",
  {
    id: text("id").primaryKey(),
    entryId: text("entry_id")
      .notNull()
      .references(() => ledgerEntries.id, { onDelete: "restrict" }),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    // Centavos com sinal (débito positivo). bigint exato — nunca float.
    amount: cents("amount").notNull(),
  },
  (t) => [
    index("postings_entry_idx").on(t.entryId),
    index("postings_account_idx").on(t.accountId),
  ],
);

/** Estado de um lançamento na fila de ingestão . */
export const STAGING_STATUS = ["pending", "confirmed", "discarded"] as const;

/**
 * Staging da ingestão (I7/I8): lançamentos parseados que aguardam confirmação.
 * `dedupeKey` é único → reimportar o mesmo arquivo não duplica (idempotência).
 */
export const stagingTransactions = sqliteTable(
  "staging_transactions",
  {
    id: text("id").primaryKey(),
    source: text("source").notNull(),
    dedupeKey: text("dedupe_key").notNull().unique(),
    /** Conta real à qual o arquivo pertence (conta-nubank / cartao-nubank). */
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id),
    occurredOn: civilDate("occurred_on").notNull(),
    description: text("description").notNull(),
    amount: cents("amount").notNull(),
    tipo: text("tipo"), // compra | pagamento | iof (fatura)
    installmentNumero: integer("installment_numero"),
    installmentTotal: integer("installment_total"),
    status: text("status", { enum: STAGING_STATUS }).notNull().default("pending"),
    ledgerEntryId: text("ledger_entry_id").references(() => ledgerEntries.id),
    /** Sugestão da IA local — apenas sugestão; a decisão é humana (I7). */
    suggestedCategoryId: text("suggested_category_id").references(
      () => categories.id,
    ),
    createdAt: createdAt(),
  },
  (t) => [
    index("staging_status_idx").on(t.status),
    check("staging_status_ck", sql`${t.status} in ('pending', 'confirmed', 'discarded')`),
  ],
);

/** Tag/Projeto — dimensão ortogonal que cruza categorias (ex.: casamento, viagem). */
export const tags = sqliteTable("tags", {
  id: text("id").primaryKey(), // slug estável
  name: text("name").notNull(),
});

/** Vínculo M2M entre um evento e suas tags. */
export const entryTags = sqliteTable(
  "entry_tags",
  {
    entryId: text("entry_id")
      .notNull()
      .references(() => ledgerEntries.id, { onDelete: "cascade" }),
    tagId: text("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.entryId, t.tagId] }),
    index("entry_tags_tag_idx").on(t.tagId),
  ],
);

/**
 * Convite para entrar na casa. O admin gera um
 * link de uso único; quem o abre define nome e a PRÓPRIA senha. Só o hash do
 * token é guardado — o link aparece uma vez, para o admin copiar.
 */
export const invites = sqliteTable(
  "invites",
  {
    id: text("id").primaryKey(),
    tokenHash: text("token_hash").notNull().unique(),
    /** Se preenchido, o convite só vale para este e-mail. */
    email: text("email"),
    role: text("role", { enum: ["admin", "user"] }).notNull().default("user"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    acceptedAt: integer("accepted_at", { mode: "timestamp_ms" }),
    acceptedBy: text("accepted_by").references(() => user.id, { onDelete: "set null" }),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [check("invites_role_ck", sql`${t.role} in ('admin', 'user')`)],
);
