/**
 * Creates an admin, or resets the password of an existing user (and ends all
 * of their sessions). Talks to the database directly, so it requires access to
 * the server — exactly who should be able to do this.
 *
 *   npm run user:create -- you@example.com "Your Name"
 *
 * The password is read from the terminal (no echo) or from NEW_USER_PASSWORD.
 */
import { isValidEmail, MIN_PASSWORD_LENGTH, upsertAdmin } from "../src/db/admin";
import { prepareDatabase } from "../src/db/bootstrap";
import { openDb } from "../src/db/open";

function readPassword(prompt: string): Promise<string> {
  const env = process.env.NEW_USER_PASSWORD;
  if (env) return Promise.resolve(env);
  if (!process.stdin.isTTY) throw new Error("No interactive terminal: set NEW_USER_PASSWORD.");
  return new Promise((resolve) => {
    process.stdout.write(prompt);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (ch: string) => {
      if (ch === "\r" || ch === "\n" || ch === "\u0004") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.off("data", onData);
        process.stdout.write("\n");
        resolve(value);
      } else if (ch === "\u0003") {
        process.exit(130);
      } else if (ch === "\u007f") {
        value = value.slice(0, -1);
      } else {
        value += ch;
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const [emailArg, ...nameParts] = process.argv.slice(2);
  const email = emailArg?.trim().toLowerCase() ?? "";
  if (!isValidEmail(email)) {
    console.error('Usage: npm run user:create -- <email> ["Name"]');
    process.exit(1);
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  const password = await readPassword("Password: ");
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must have at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  if (!process.env.NEW_USER_PASSWORD && password !== (await readPassword("Repeat password: "))) {
    throw new Error("Passwords do not match.");
  }

  await prepareDatabase(url);
  const db = openDb(url);
  try {
    const result = await upsertAdmin(db, { email, password, name: nameParts.join(" ") });
    console.log(
      result === "created" ? `Admin ${email} created.` : `Password for ${email} reset; open sessions ended.`,
    );
  } finally {
    db.$client.close();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
