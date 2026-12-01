/**
 * Administrator accounts written straight to the database. Sign-up through the
 * API is always closed, so this is the only way to create the first admin
 * (boot-time `ADMIN_EMAIL`/`ADMIN_PASSWORD`, or `npm run user:create`).
 * Everyone else joins through an invite.
 */
import { and, eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";

import { account, session, user } from "./auth-schema";
import type { Db } from "./open";

export const MIN_PASSWORD_LENGTH = 12;

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function hasAnyUser(db: Db): Promise<boolean> {
  const [row] = await db.select({ id: user.id }).from(user).limit(1);
  return Boolean(row);
}

/**
 * Creates an admin, or — if the e-mail already exists — replaces that user's
 * password and ends all their sessions.
 */
export async function upsertAdmin(
  db: Db,
  input: { email: string; name: string; password: string },
): Promise<"created" | "password-reset"> {
  const email = input.email.trim().toLowerCase();
  if (!isValidEmail(email)) throw new Error(`Invalid e-mail: ${email}`);
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must have at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  const hash = await hashPassword(input.password);
  const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));

  if (existing) {
    await db.transaction(async (tx) => {
      const updated = await tx
        .update(account)
        .set({ password: hash })
        .where(and(eq(account.userId, existing.id), eq(account.providerId, "credential")))
        .returning({ id: account.id });
      if (updated.length === 0) {
        await tx.insert(account).values({
          id: crypto.randomUUID(),
          accountId: existing.id,
          providerId: "credential",
          userId: existing.id,
          password: hash,
        });
      }
      await tx.delete(session).where(eq(session.userId, existing.id));
    });
    return "password-reset";
  }

  const userId = crypto.randomUUID();
  await db.transaction(async (tx) => {
    await tx
      .insert(user)
      .values({ id: userId, name: input.name.trim() || "Admin", email, emailVerified: true, role: "admin" });
    await tx.insert(account).values({
      id: crypto.randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: hash,
    });
  });
  return "created";
}
