/**
 * Convites para entrar na casa.
 *
 * O admin gera um link de uso único; quem o abre escolhe nome e a PRÓPRIA
 * senha — o admin nunca vê nem define senha de ninguém. Só o SHA-256 do token
 * fica no banco: vazar o banco não vaza convites utilizáveis.
 */
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { APIError } from "better-auth/api";
import { db } from "@/db/client";
import { invites, user } from "@/db/schema";
import { auth } from "@/lib/auth/auth";

export type PapelConvite = "admin" | "user";

const VALIDADE_PADRAO_DIAS = 7;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Cria um convite. O `token` só existe neste retorno — mostrar uma vez. */
export async function criarConvite(input: {
  email?: string;
  role: PapelConvite;
  criadoPor: string;
  validadeDias?: number;
}): Promise<{ id: string; token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const id = crypto.randomUUID();
  const dias = input.validadeDias ?? VALIDADE_PADRAO_DIAS;
  const expiresAt = new Date(Date.now() + dias * 24 * 60 * 60 * 1000);
  await db.insert(invites).values({
    id,
    tokenHash: hashToken(token),
    email: input.email?.trim().toLowerCase() || null,
    role: input.role,
    createdBy: input.criadoPor,
    expiresAt,
  });
  return { id, token, expiresAt };
}

export type StatusConvite = "pendente" | "aceito" | "revogado" | "expirado";

function statusDe(c: typeof invites.$inferSelect, agora = new Date()): StatusConvite {
  if (c.acceptedAt) return "aceito";
  if (c.revokedAt) return "revogado";
  if (c.expiresAt <= agora) return "expirado";
  return "pendente";
}

/** Convites recentes (os 50 últimos), com status derivado. */
export async function listConvites() {
  const rows = await db
    .select({ convite: invites, aceitoPorNome: user.name })
    .from(invites)
    .leftJoin(user, eq(user.id, invites.acceptedBy))
    .orderBy(desc(invites.createdAt))
    .limit(50);
  return rows.map(({ convite, aceitoPorNome }) => ({
    id: convite.id,
    email: convite.email,
    role: convite.role,
    expiresAt: convite.expiresAt,
    createdAt: convite.createdAt,
    aceitoPorNome,
    status: statusDe(convite),
  }));
}

/** Revoga um convite ainda pendente (no-op se já usado/revogado). */
export async function revogarConvite(id: string): Promise<void> {
  await db
    .update(invites)
    .set({ revokedAt: new Date() })
    .where(and(eq(invites.id, id), isNull(invites.acceptedAt), isNull(invites.revokedAt)));
}

/** O convite do token, se ainda pode ser usado. */
export async function conviteValido(token: string) {
  if (!token) return null;
  const [c] = await db
    .select()
    .from(invites)
    .where(
      and(
        eq(invites.tokenHash, hashToken(token)),
        isNull(invites.acceptedAt),
        isNull(invites.revokedAt),
        gt(invites.expiresAt, new Date()),
      ),
    );
  return c ?? null;
}

/**
 * Aceita o convite criando o usuário. Reivindica o convite ANTES de criar a
 * conta (dois envios do mesmo link não criam duas contas); se a criação
 * falhar, devolve o convite ao estado pendente.
 */
export async function aceitarConvite(input: {
  token: string;
  name: string;
  email: string;
  password: string;
}): Promise<{ error: string } | { userId: string; email: string }> {
  const convite = await conviteValido(input.token);
  if (!convite) return { error: "Convite inválido, expirado ou já usado." };
  const email = input.email.trim().toLowerCase();
  if (convite.email && convite.email !== email) {
    return { error: `Este convite é para ${convite.email}.` };
  }

  const agora = new Date();
  const [claimed] = await db
    .update(invites)
    .set({ acceptedAt: agora })
    .where(and(eq(invites.id, convite.id), isNull(invites.acceptedAt), isNull(invites.revokedAt)))
    .returning({ id: invites.id });
  if (!claimed) return { error: "Convite inválido, expirado ou já usado." };

  try {
    // Sem headers = chamada do servidor (o plugin admin permite): o convite
    // é a autorização.
    const { user: novo } = await auth.api.createUser({
      body: { name: input.name, email, password: input.password, role: convite.role },
    });
    await db.update(invites).set({ acceptedBy: novo.id }).where(eq(invites.id, convite.id));
    return { userId: novo.id, email };
  } catch (e) {
    await db.update(invites).set({ acceptedAt: null }).where(eq(invites.id, convite.id));
    if (e instanceof APIError) {
      return { error: e.body?.message ?? "Não foi possível criar a conta." };
    }
    throw e;
  }
}
