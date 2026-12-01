/**
 * Convites: link de uso único, restrição por
 * e-mail, revogação/expiração e corrida de dois aceites simultâneos.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { invites, user } from "@/db/schema";
import { aceitarConvite, conviteValido, criarConvite, revogarConvite } from "@/server/invites";

const SENHA = "senha-de-teste-123";
let adminId: string;

beforeAll(async () => {
  adminId = crypto.randomUUID();
  await db.insert(user).values({ id: adminId, name: "Admin", email: `admin-${adminId}@t.local`, role: "admin" });
});

describe("convites", () => {
  it("aceite cria o usuário com o papel do convite e queima o link", async () => {
    const { token } = await criarConvite({ role: "admin", criadoPor: adminId });
    const email = `nova-${crypto.randomUUID()}@t.local`;
    const r = await aceitarConvite({ token, name: "Nova", email, password: SENHA });
    expect("userId" in r).toBe(true);
    const [u] = await db.select().from(user).where(eq(user.email, email));
    expect(u.role).toBe("admin");
    expect(await conviteValido(token)).toBeNull();
    const de_novo = await aceitarConvite({ token, name: "Outra", email: `x-${email}`, password: SENHA });
    expect(de_novo).toEqual({ error: "Convite inválido, expirado ou já usado." });
  });

  it("respeita o e-mail do convite", async () => {
    const email = `certo-${crypto.randomUUID()}@t.local`;
    const { token } = await criarConvite({ email, role: "user", criadoPor: adminId });
    const errado = await aceitarConvite({ token, name: "X", email: "errado@t.local", password: SENHA });
    expect("error" in errado && errado.error).toMatch(/é para/);
    const certo = await aceitarConvite({ token, name: "X", email: email.toUpperCase(), password: SENHA });
    expect("userId" in certo).toBe(true);
  });

  it("revogado e expirado não valem", async () => {
    const { id, token } = await criarConvite({ role: "user", criadoPor: adminId });
    await revogarConvite(id);
    expect(await conviteValido(token)).toBeNull();

    const exp = await criarConvite({ role: "user", criadoPor: adminId });
    await db.update(invites).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(invites.id, exp.id));
    expect(await conviteValido(exp.token)).toBeNull();
  });

  it("dois aceites simultâneos criam UMA conta", async () => {
    const { token } = await criarConvite({ role: "user", criadoPor: adminId });
    const rs = await Promise.all([
      aceitarConvite({ token, name: "A", email: `a-${crypto.randomUUID()}@t.local`, password: SENHA }),
      aceitarConvite({ token, name: "B", email: `b-${crypto.randomUUID()}@t.local`, password: SENHA }),
    ]);
    expect(rs.filter((r) => "userId" in r)).toHaveLength(1);
  });

  it("e-mail já cadastrado devolve o convite para pendente", async () => {
    const { token } = await criarConvite({ role: "user", criadoPor: adminId });
    const r = await aceitarConvite({ token, name: "Dup", email: `admin-${adminId}@t.local`, password: SENHA });
    expect("error" in r).toBe(true);
    expect(await conviteValido(token)).not.toBeNull();
  });
});
