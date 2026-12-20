/**
 * Candidate scanner for untranslated English UI copy in apps/web/src.
 * Usage: bun scripts/i18n-audit.ts [--report] [path...]
 * Prints `path:line: snippet` per candidate; exits 1 when candidates remain unless --report is given.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const args = process.argv.slice(2);
const report = args.includes("--report");
const paths = args.filter((a) => !a.startsWith("--"));
const roots = paths.length ? paths : ["apps/web/src"];
const allowPath = "scripts/i18n-allowlist.txt";
const allow = existsSync(allowPath)
  ? readFileSync(allowPath, "utf8")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"))
      .map((l) => {
        const hit = l.match(/^([^|]+)\|(.*)$/);
        return hit ? { glob: hit[1]!.trim(), re: new RegExp(hit[2]!.trim()) } : null;
      })
      .filter((x): x is { glob: string; re: RegExp } => x !== null)
  : [];

function globToRe(glob: string) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `^${escaped
      .replace(/\*\*/g, "__DOUBLESTAR__")
      .replace(/\*/g, "[^/]*")
      .replace(/__DOUBLESTAR__/g, ".*")}$`,
  );
}

function walk(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

const skipFile = (file: string) =>
  /\.test\.(ts|tsx)$/.test(file) || file.includes("/src/i18n/") || file.endsWith("api/types.ts");

const JSX_TEXT = />([^<>{}\n]*[A-Za-z]{2,}[^<>{}\n]*)</g;
const UI_ATTR = /\b(?:placeholder|title|aria-label|alt|label)=["']([^"']*[A-Za-z]{2,}[^"']*)["']/g;
const UI_CALL = /\b(?:toast|setError|setBlocked|alert|confirm)\(\s*(["'`])([A-Z][^"'`\n]{2,})\1/g;
const LABEL_PROP = /\b(?:label|placeholder|title|hint|description):\s*(["'])([A-Z][^"'\n]{2,})\1/g;
const LOOKS_UI = (s: string) =>
  /[A-Za-z]{2,}/.test(s) &&
  (s.includes(" ") || /^[A-Z("'“‘]/.test(s)) &&
  !/^(https?:|#|\/|\.\/|[\w.-]+\.(?:ts|tsx|css|png|jpg|json)$)/.test(s) &&
  !/^[A-Z][a-z]+(?:[A-Z][a-z]+)+$/.test(s);

const findings: string[] = [];
for (const root of roots) {
  if (!existsSync(root)) continue;
  const files = statSync(root).isDirectory() ? walk(root) : [root];
  for (const file of files) {
    if (skipFile(file)) continue;
    const rel = relative(process.cwd(), file);
    const isTsx = file.endsWith(".tsx");
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((line, idx) => {
      if (/(?:^|[^\w.])(?:t|tr)\(/.test(line) || /(?:^|[^\w.])tGlobal\(/.test(line) || line.trim().startsWith("//"))
        return;
      const fileAllow = allow.filter((a) => globToRe(a.glob).test(rel) || globToRe(a.glob).test(file));
      const allowed = (text: string) => fileAllow.some((a) => a.re.test(text));
      const hits: string[] = [];
      const res = isTsx ? [JSX_TEXT, UI_ATTR, UI_CALL, LABEL_PROP] : [UI_CALL, LABEL_PROP];
      for (const re of res) {
        re.lastIndex = 0;
        for (const m of line.matchAll(re)) {
          const text = (re === UI_ATTR ? m[1] : re === UI_CALL || re === LABEL_PROP ? m[2] : m[1])?.trim() ?? "";
          if (
            text &&
            LOOKS_UI(text) &&
            !/[=<>|&]/.test(text) &&
            !/\bRecord\b/.test(text) &&
            !allowed(text) &&
            !(/^[A-Z][a-z]+$/.test(text) && new RegExp(`(=>|Promise<|Record<|Array<|\\btype\\b)\\s*${text}`).test(line))
          )
            hits.push(text);
        }
      }
      for (const h of hits) findings.push(`${rel}:${idx + 1}: ${h}`);
    });
  }
}

for (const f of findings) console.log(f);
console.log(`${findings.length} candidate(s)`);
if (findings.length && !report) process.exit(1);
