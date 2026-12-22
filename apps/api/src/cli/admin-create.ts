/** bun admin:create — interactive admin account creation (or pass --username --email --password). */
import { AuthError, AuthService } from "@openmanga/auth";
import { getConfig } from "@openmanga/config";
import { createDb } from "@openmanga/db";
import { z } from "zod";
import { cliText } from "./cli-lang.ts";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function ask(q: string, hidden = false): Promise<string> {
  process.stdout.write(q);
  if (hidden && process.stdin.isTTY) process.stdin.setRawMode?.(true);
  let buf = "";
  for await (const chunk of process.stdin) {
    const s = new TextDecoder().decode(chunk as Uint8Array);
    for (const ch of s) {
      if (ch === "\r" || ch === "\n") {
        if (hidden && process.stdin.isTTY) process.stdin.setRawMode?.(false);
        process.stdout.write("\n");
        return buf;
      }
      if (ch === "") process.exit(1);
      if (ch === "") buf = buf.slice(0, -1);
      else buf += ch;
    }
  }
  return buf;
}

const config = getConfig();
const env = process.env;
const username = arg("username") ?? (await ask(cliText(env, { en: "Username: ", zh: "用户名：" })));
const email = arg("email") ?? (await ask(cliText(env, { en: "Email: ", zh: "邮箱：" })));
const password =
  arg("password") ??
  (await ask(cliText(env, { en: "Password (min 10 chars): ", zh: "密码（至少 10 个字符）：" }), true));

const { db, client } = createDb(config.DATABASE_URL, { max: 1 });
try {
  const auth = new AuthService(db, { secret: config.SESSION_SECRET, sessionTtlDays: config.SESSION_TTL_DAYS });
  const u = await auth.createUser({ username, email, password }, "admin");
  console.log(
    cliText(
      env,
      { en: "Admin created: {name} <{email}> ({id})", zh: "已创建管理员：{name} <{email}>（{id}）" },
      {
        name: u.username,
        email: u.email,
        id: u.id,
      },
    ),
  );
} catch (e) {
  if (e instanceof AuthError || e instanceof z.ZodError) {
    const reason = e instanceof z.ZodError ? e.issues.map((i) => i.message).join("; ") : e.message;
    console.error(cliText(env, { en: "Could not create admin: {reason}", zh: "无法创建管理员：{reason}" }, { reason }));
    process.exitCode = 1;
  } else throw e;
} finally {
  await client.end();
  process.exit();
}
